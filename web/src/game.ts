import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';

import { api, type Classification, type Color, type GameDetail, type LineMove, type Meta, type Review } from './api';
import { CLASS_COLORS, evalGraph, type EvalGraph } from './evalgraph';
import type { View } from './main';
import { destroyBoard, watchSize } from './playboard';
import { chipCounts, isError, matchesChip, nextMistake, nextMove, phaseBands, type ChipKind } from './reviewmath';
import { debounce, fill, fmtClock, h, icon, modal, resultBadge, toast } from './ui';

const GLYPH: Record<Classification, string> = { book: '', best: '', good: '', inaccuracy: '?!', mistake: '?', blunder: '??' };
const LABEL: Record<Classification, string> = {
  book: 'Book',
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};
const CHIPS: { kind: ChipKind; label: string; dot?: string }[] = [
  { kind: 'book', label: 'Book' },
  { kind: 'only_move', label: 'Only move' },
  { kind: 'best', label: 'Best', dot: CLASS_COLORS.best },
  { kind: 'good', label: 'Good', dot: CLASS_COLORS.good },
  { kind: 'inaccuracy', label: 'Inaccuracy', dot: CLASS_COLORS.inaccuracy },
  { kind: 'mistake', label: 'Mistake', dot: CLASS_COLORS.mistake },
  { kind: 'blunder', label: 'Blunder', dot: CLASS_COLORS.blunder },
  { kind: 'missed_chance', label: 'Missed chance' },
  { kind: 'time_trouble', label: 'Time trouble' },
];
const LINE_SHOWN = 4; // engine line moves shown before "Show all"
const keys = (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)] as Key[];

export async function renderGame(root: HTMLElement, id: number, startPly?: number): Promise<View> {
  const [g, meta, firstReview]: [GameDetail, Meta, Review] = await Promise.all([api.game(id), api.meta(), api.review(id)]);
  let review = firstReview;
  const startWhite = g.start_fen.split(' ')[1] === 'w';
  const firstMoveNo = Number(g.start_fen.split(' ')[5] ?? 1);
  let ply = startPly ?? g.moves.length; // final position by default, like most review tools
  let orientation: Color = g.user_color ?? 'white';
  let preview: LineMove | null = null;
  let graph: EvalGraph | undefined;
  let pollTimer: number | undefined;
  let destroyed = false;

  const moverOf = (i: number): Color => ((i % 2 === 0) === startWhite ? 'white' : 'black');
  const moveLabel = (i: number) =>
    `${Math.floor((i + (startWhite ? 0 : 1)) / 2) + firstMoveNo}${moverOf(i) === 'white' ? '.' : '...'}`;
  const analysed = () => !!review.run && review.moves.length === g.moves.length;

  // ---------- board ----------
  const boardEl = h('div', { class: 'cg-host' });
  const evalFill = h('div', { class: 'eval-fill' });
  const evalBar = h('div', { class: 'eval-bar' }, evalFill);
  const topBar = h('div', { class: 'player-bar' });
  const bottomBar = h('div', { class: 'player-bar' });
  const starBtn = h('button', { class: 'icon-btn star', title: 'Star (s)', onClick: toggleStar });

  // Created once boardEl is in the page (below): chessground measures the board when it starts,
  // and a detached element measures 0x0, which breaks arrow drawing.
  let cg!: Api;
  let resize!: ResizeObserver;

  // ---------- move list ----------
  const moveList = h('div', { class: 'move-list' });
  const cells: HTMLButtonElement[] = [];
  const rows: HTMLElement[] = [];
  g.moves.forEach((_, i) => {
    if (moverOf(i) === 'white' || i === 0) {
      const row = h('div', { class: 'move-row' }, h('span', { class: 'move-no' }, moveLabel(i).replace(/\.+$/, '.')));
      if (moverOf(i) === 'black') row.append(h('span', { class: 'move empty' }, '…'));
      rows.push(row);
    }
    const cell = h('button', { class: 'move', onClick: () => go(i + 1) });
    cells.push(cell);
    rows[rows.length - 1].append(cell);
  });
  moveList.append(...rows);
  const movesCard = h('section', { class: 'card moves-card' }, moveList);

  function paintCells() {
    g.moves.forEach((m, i) => {
      const r = analysed() ? review.moves[i] : null;
      const cell = cells[i];
      cell.className = `move${r && (isError(r.classification) || r.classification === 'book') ? ` cls-${r.classification}` : ''}${r?.only_move ? ' only' : ''}`;
      cell.title = r ? `${LABEL[r.classification]}${r.only_move ? ', only move' : ''}${r.missed_chance ? ', missed chance' : ''}` : '';
      fill(
        cell,
        h('span', {}, m.san, r ? h('span', { class: 'glyph' }, r.only_move ? '!' : GLYPH[r.classification]) : null),
        h(
          'span',
          { class: 'move-clock' },
          r?.time_trouble ? h('span', { class: 'tt', title: 'Played in time trouble' }, icon('clock')) : null,
          fmtClock(m.clock),
        ),
      );
    });
    cells.forEach((c, i) => c.classList.toggle('current', i === ply - 1));
  }

  function clockFor(color: Color): number | null {
    for (let i = ply - 1; i >= 0; i--) if (moverOf(i) === color) return g.moves[i].clock;
    return null;
  }

  function paintBars() {
    const bar = (color: Color) => {
      const clock = clockFor(color);
      return [
        h('span', { class: `piece-dot ${color}` }),
        h('span', { class: g.user_color === color ? 'me' : '' }, color === 'white' ? g.white : g.black),
        (color === 'white' ? g.white_elo : g.black_elo) ? h('span', { class: 'muted small' }, ` ${color === 'white' ? g.white_elo : g.black_elo}`) : null,
        h('span', { class: 'spacer' }),
        clock != null ? h('span', { class: `clock${clock < 30 ? ' low' : ''}` }, fmtClock(clock)) : null,
      ];
    };
    fill(topBar, bar(orientation === 'white' ? 'black' : 'white'));
    fill(bottomBar, bar(orientation));
  }

  function paintEvalBar() {
    const pos = analysed() ? review.positions[ply] : null;
    evalBar.hidden = !pos;
    if (!pos) return;
    evalFill.style.height = `${pos.win}%`;
    evalBar.classList.toggle('flipped', orientation === 'black');
    evalBar.title = `Evaluation: ${pos.eval}`;
  }

  function bestArrow(): DrawShape[] {
    if (!analysed() || preview) return [];
    const best = ply === 0 ? review.moves[0]?.best_uci : review.moves[ply - 1]?.next_best_uci;
    if (!best) return [];
    const [orig, dest] = keys(best);
    return [{ orig, dest, brush: 'paleBlue' }];
  }

  function go(target: number) {
    const next = Math.max(0, Math.min(g.moves.length, target));
    if (next !== ply) lineOpen = false;
    ply = next;
    preview = null;
    const m = g.moves[ply - 1];
    const fen = m ? m.fen : g.start_fen;
    const turn: Color = fen.split(' ')[1] === 'w' ? 'white' : 'black';
    cg.set({ fen, turnColor: turn, check: m?.check ? turn : false, lastMove: m ? keys(m.uci) : undefined });
    cg.setAutoShapes(bestArrow());
    cells.forEach((c, i) => c.classList.toggle('current', i === ply - 1));
    scrollMoveList(cells[ply - 1]);
    graph?.setPly(ply);
    paintBars();
    paintEvalBar();
    paintMoveCard();
  }

  /** Keep the current move visible inside the move list without scrolling the page itself. */
  function scrollMoveList(cell: HTMLElement | undefined) {
    if (!cell) {
      movesCard.scrollTop = 0;
      return;
    }
    const top = cell.offsetTop;
    const bottom = top + cell.offsetHeight;
    if (top < movesCard.scrollTop) movesCard.scrollTop = top - 8;
    else if (bottom > movesCard.scrollTop + movesCard.clientHeight) movesCard.scrollTop = bottom - movesCard.clientHeight + 8;
  }

  function showPreview(lm: LineMove) {
    preview = lm;
    const turn: Color = lm.fen.split(' ')[1] === 'w' ? 'white' : 'black';
    cg.set({ fen: lm.fen, turnColor: turn, check: lm.san.includes('+') || lm.san.includes('#') ? turn : false, lastMove: keys(lm.uci) });
    cg.setAutoShapes([]);
    paintMoveCard();
  }

  function flip() {
    orientation = orientation === 'white' ? 'black' : 'white';
    cg.set({ orientation });
    paintBars();
    paintEvalBar();
  }

  // ---------- coach card: the current move, first thing on the right ----------
  const moveCard = h('section', { class: 'card move-card', 'aria-live': 'polite' });
  let lineOpen = false;

  /** Your next mistake or blunder (any side's when you didn't play this game), from the current move. */
  function goNextMistake() {
    const target = nextMistake(review.moves, ply, g.user_color);
    if (target != null) go(target);
    else toast(g.user_color ? 'No mistakes or blunders of yours in this game.' : 'No mistakes or blunders in this game.');
  }

  function paintMoveCard() {
    moveCard.hidden = !analysed();
    if (!analysed()) return;
    if (ply === 0) {
      fill(moveCard,
        h('p', { class: 'muted' }, 'Start position. Step through the game with ← and →, or click the graph below.'),
        h('div', { class: 'mc-actions' }, h('button', { class: 'btn primary', onClick: goNextMistake }, 'Go to the first mistake')));
      return;
    }
    const m = review.moves[ply - 1];
    const better = !!m.best_uci && m.best_uci !== m.uci && m.classification !== 'best' && m.classification !== 'book';
    const line = lineOpen ? m.best_line : m.best_line.slice(0, LINE_SHOWN);
    fill(
      moveCard,
      h(
        'div',
        { class: 'mc-head' },
        h('span', { class: `cls-badge cls-${m.classification}` }, LABEL[m.classification]),
        m.only_move ? h('span', { class: 'cls-badge cls-only', title: 'Every other move was at least 15% worse' }, 'Only move') : null,
        m.missed_chance ? h('span', { class: 'cls-badge cls-missed', title: 'Your opponent had just made a mistake, and this move gave it back' }, 'Missed chance') : null,
        h('strong', { class: 'mc-move' }, `${moveLabel(ply - 1)} ${m.san}${m.only_move ? '!' : GLYPH[m.classification]}`),
        h('span', { class: 'spacer' }),
        h('span', { class: 'eval-chip', title: "Evaluation before and after the move (White's view)" }, `${m.eval_before} to ${m.eval_after}`),
      ),
      h('p', { class: 'explanation' }, m.explanation, m.explanation_source === 'llm' ? h('span', { class: 'src-tag' }, 'coach') : null),
      m.tags.length
        ? h('div', { class: 'row gap wrap tag-row' }, m.tags.map((t) =>
            h('span', { class: `chip motif-${t.kind}`, title: t.kind === 'allowed' ? 'Your opponent could punish this with' : 'The better move used' },
              `${t.kind === 'allowed' ? 'Allows' : 'Missed'}: ${t.label}`)))
        : null,
      better
        ? h(
            'div',
            { class: 'best-line' },
            h('span', { class: 'muted small' }, `Engine line after ${m.best_san} (${m.eval_before}):`),
            line.map((lm) =>
              h('button', { class: `line-move${preview === lm ? ' on' : ''}`, title: 'Show on board', onClick: () => showPreview(lm) }, lm.san),
            ),
            m.best_line.length > LINE_SHOWN
              ? h('button', { class: 'line-move more', onClick: () => { lineOpen = !lineOpen; paintMoveCard(); } }, lineOpen ? 'Show less' : 'Show all')
              : null,
          )
        : null,
      preview ? h('div', { class: 'muted small' }, 'Showing the engine line. Press ← or → to return to the game.') : null,
      m.time_spent != null
        ? h(
            'div',
            { class: `muted small${m.time_trouble ? ' tt-text' : ''}` },
            m.time_trouble ? icon('clock') : null,
            `Spent ${fmtClock(m.time_spent)}`,
            m.clock != null ? `, ${fmtClock(m.clock)} left` : '',
            m.time_trouble ? ', in time trouble' : '',
          )
        : null,
      h(
        'div',
        { class: 'mc-actions' },
        better && m.best_line[0]
          ? h('button', { class: 'btn primary', onClick: () => showPreview(m.best_line[0]) }, 'Show the better move')
          : null,
        h('button', { class: `btn ${better ? 'ghost' : 'primary'}`, title: 'Next mistake (n)', onClick: goNextMistake }, 'Next mistake'),
      ),
    );
  }

  // ---------- analysis card ----------
  const progressEl = h('div');
  const analysisBody = h('div', { class: 'stack' });
  const analysisCard = h('section', { class: 'card analysis-card' }, progressEl, analysisBody);

  function paintProgress() {
    const p = review.pending;
    if (!p || p.status === 'done') return fill(progressEl);
    if (p.status === 'error') return fill(progressEl, h('p', { class: 'error-text' }, `Analysis failed: ${p.error}`));
    const pct = p.total ? Math.round((100 * p.progress) / p.total) : 0;
    fill(
      progressEl,
      h(
        'div',
        { class: 'progress-row' },
        h('span', { class: 'small' }, p.status === 'queued' ? 'Waiting for the engine…' : `Analyzing move ${Math.max(0, p.progress - 1)} of ${p.total - 1}…`),
        h('div', { class: 'progress' }, h('div', { class: 'progress-fill', style: `width:${pct}%` })),
      ),
    );
  }

  // ---------- explanations card: export for an AI chat, import its reply, re-run the engine ----------
  const coachCard = h('section', { class: 'card coach-card' });

  function paintCoach() {
    const run = review.run;
    coachCard.hidden = !run || !analysed();
    if (!run || !analysed()) return;
    const busy = review.pending && review.pending.status !== 'error';
    const keyCount = review.moves.filter((m) => isError(m.classification)).length;
    const fromCoach = review.moves.filter((m) => m.explanation_source === 'llm').length;
    const exportBtn = (scope: 'game' | 'key', label: string, sub: string, n: number) =>
      h('button', { class: 'btn ghost export-btn', disabled: !n, title: n ? '' : 'Nothing to export', onClick: () => exportBatch(scope) },
        h('span', { class: 'row gap' }, icon('download'), label), h('small', {}, sub));
    fill(
      coachCard,
      h('div', { class: 'row gap' }, h('h3', {}, 'Explanations'), h('span', { class: 'spacer' }),
        fromCoach ? h('span', { class: 'src-tag' }, `${fromCoach} of ${review.moves.length} from your coach`) : null),
      review.coach_summary ? h('div', { class: 'coach-summary' }, h('strong', {}, 'Coach summary'), h('p', {}, review.coach_summary)) : null,
      h('p', { class: 'muted small' },
        'Explanations are written from the engine data. For a coach-style review, export this game, paste it into any AI chat, then import its reply here. To do many games at once, use Explain with AI in the Library.'),
      h('div', { class: 'export-row' },
        exportBtn('game', 'Whole game', `Every move, ${review.moves.length} in all`, review.moves.length),
        exportBtn('key', 'Key moments', keyCount === 1 ? 'The 1 inaccuracy, mistake or blunder' : keyCount ? `The ${keyCount} inaccuracies, mistakes and blunders` : 'No errors in this game', keyCount)),
      h('button', { class: 'btn primary', onClick: importExplanations }, icon('upload'), 'Import reply'),
      h('div', { class: 'analysis-foot' },
        h('span', { class: 'muted small' }, `${run.engine ?? 'Engine'}, ${run.movetime_ms ? `${run.movetime_ms} ms per move` : `depth ${run.depth}`}`),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn ghost sm', onClick: analyze, disabled: !!busy || !meta.engine.available, title: 'Analyze this game again with the current engine settings' },
          icon('engine'), 'Re-run analysis')),
    );
  }

  // ---------- accuracy (header), summary chips, timeline ----------
  const accHead = h('div', { class: 'acc-head' });
  const chipsEl = h('div', { class: 'review-chips' });
  const graphEl = h('div', { class: 'graph', title: 'Click to jump to a move' });
  const phaseLabels = h('div', { class: 'phase-labels', 'aria-hidden': 'true' });
  const criticalRow = h('div', { class: 'critical-row' });
  const timelineCard = h('section', { class: 'card timeline-card', 'aria-label': 'How the game went' },
    h('div', { class: 'timeline-head' }, h('h3', {}, 'How the game went'), h('span', { class: 'muted small' }, 'Click the graph or a moment to jump there')),
    graphEl, phaseLabels, criticalRow);

  function paintAnalysis() {
    graph?.destroy();
    graph = undefined;
    paintProgress();
    paintCoach();
    const run = review.run;
    const busy = review.pending && review.pending.status !== 'error';
    const ready = !!run && analysed();
    timelineCard.hidden = !ready;
    chipsEl.hidden = !ready;
    accHead.hidden = !ready;
    analysisCard.hidden = ready && !review.pending;

    if (!run || !analysed()) {
      if (busy) return fill(analysisBody);
      fill(
        analysisBody,
        meta.engine.available
          ? h(
              'div',
              { class: 'analyze-cta' },
              h(
                'div',
                {},
                h('strong', {}, 'Review this game with Stockfish'),
                h('div', { class: 'muted small' }, 'Classifies every move, finds the critical moments and draws the evaluation graph.'),
              ),
              h('button', { class: 'btn primary', onClick: analyze }, review.pending ? 'Retry' : 'Analyze'),
            )
          : h('div', { class: 'notice' }, 'Stockfish was not found. Install it and set ', h('code', {}, 'path'), ' under [engine] in config.toml, then restart.'),
      );
      return;
    }
    fill(analysisBody);

    // Header: your accuracy first, then the opponent's (White, Black when you didn't play).
    const sides: Color[] = g.user_color ? [g.user_color, g.user_color === 'white' ? 'black' : 'white'] : ['white', 'black'];
    const accOf = (c: Color) => (c === 'white' ? run.white_accuracy : run.black_accuracy);
    const nameOf = (c: Color) => (c === 'white' ? g.white : g.black);
    fill(accHead, sides.map((c, i) =>
      h('div', { class: `acc-item${g.user_color === c ? ' me' : ''}`, title: `${nameOf(c)}: accuracy ${accOf(c)?.toFixed(1) ?? 'unknown'}` },
        h('span', { class: 'acc-num' }, accOf(c)?.toFixed(1) ?? '–'),
        h('span', { class: 'muted small' }, g.user_color ? (i === 0 ? 'your accuracy' : 'opponent') : nameOf(c)))));

    // Summary chips: your moves (both sides when you didn't play). Clicking one jumps to the next such move.
    const chipRow = (c: Color, label: string) => {
      const counts = chipCounts(review.moves, c);
      return h('div', { class: 'chip-row' },
        h('span', { class: 'chip-row-label' }, label),
        CHIPS.filter((k) => counts[k.kind] > 0 || ['best', 'inaccuracy', 'mistake', 'blunder'].includes(k.kind)).map((k) =>
          h('button', {
            class: `sum-chip sum-${k.kind}`, disabled: !counts[k.kind],
            title: counts[k.kind] ? `Jump to the next ${k.label.toLowerCase()} move` : `No ${k.label.toLowerCase()} moves`,
            onClick: () => {
              const target = nextMove(review.moves, ply, (m) => matchesChip(m, k.kind), c);
              if (target != null) go(target);
            },
          },
          k.dot ? h('span', { class: 'cls-dot', style: `background:${k.dot}` }) : null,
          `${k.label} ${counts[k.kind]}`)));
    };
    fill(chipsEl, g.user_color ? chipRow(g.user_color, 'Your moves') : [chipRow('white', g.white), chipRow('black', g.black)]);

    // Timeline: the eval graph with book / middlegame / endgame bands, then the critical moments as buttons.
    const bands = phaseBands(review.moves);
    const total = Math.max(1, review.positions.length - 1);
    const pct = (p: number) => `${(100 * p) / total}%`;
    // Each label spans its phase and is cut short when the phase is narrow, so neighbours never overlap.
    const starts: [string, number][] = [];
    if (bands.bookEnd) starts.push(['Book', 0], ['Opening', bands.bookEnd]);
    else starts.push(['Opening', 0]);
    if (bands.middlegame != null) starts.push(['Middlegame', Math.max(bands.middlegame - 1, bands.bookEnd)]);
    if (bands.endgame != null) starts.push(['Endgame', bands.endgame - 1]);
    fill(phaseLabels, starts.map(([label, at], i) => {
      const end = i + 1 < starts.length ? starts[i + 1][1] : total;
      return end > at ? h('span', { style: `left:${pct(at)};width:${pct(end - at)}`, title: label }, label) : null;
    }));
    const critical = review.moves.filter((m) => m.classification === 'mistake' || m.classification === 'blunder');
    fill(criticalRow,
      critical.length
        ? critical.map((m) =>
            h('button', { class: `crit cls-${m.classification}${g.user_color && m.color !== g.user_color ? ' theirs' : ''}`, onClick: () => go(m.ply),
              title: `${m.color === g.user_color ? 'Your' : `${m.color === 'white' ? 'White' : 'Black'}'s`} ${m.classification}, ${Math.round(m.win_drop) >= 1 ? `−${Math.round(m.win_drop)}%` : `${m.eval_before} to ${m.eval_after}`}${m.time_trouble ? ', in time trouble' : ''}` },
              h('span', { class: `piece-dot ${m.color}` }),
              `${moveLabel(m.ply - 1)} ${m.san}${GLYPH[m.classification]}`,
              m.time_trouble ? h('span', { class: 'tt' }, icon('clock')) : null))
        : h('p', { class: 'muted small' }, 'No mistakes or blunders in this game.'));
    graph = evalGraph(
      graphEl,
      review.positions.map((p) => p.win),
      review.moves.filter((m) => isError(m.classification)).map((m) => ({ ply: m.ply, cls: m.classification })),
      go,
      bands,
    );
    graph.setPly(ply);
  }

  let markedReviewed = false;
  function applyReview() {
    if (analysed() && !markedReviewed) {
      markedReviewed = true;
      void api.markReviewed(g.id).catch(() => (markedReviewed = false));
    }
    paintCells();
    paintAnalysis();
    go(ply);
  }

  async function analyze() {
    try {
      review = await api.analyze(g.id);
      paintAnalysis();
      poll();
    } catch (err) {
      toast((err as Error).message, { error: true });
    }
  }

  function poll() {
    clearTimeout(pollTimer);
    if (destroyed || !review.pending || review.pending.status === 'error') return;
    pollTimer = window.setTimeout(async () => {
      const next = await api.review(g.id).catch(() => null);
      if (destroyed) return;
      if (!next) return void (pollTimer = window.setTimeout(poll, 3000)); // app busy or restarting: try again
      const changed = next.run?.id !== review.run?.id || next.pending?.status !== review.pending?.status;
      review = next;
      if (changed) applyReview();
      else paintProgress();
      poll();
    }, 700);
  }

  async function exportBatch(scope: 'game' | 'key') {
    try {
      const res = await api.llmBatch(g.id, scope);
      const text = h('textarea', { class: 'paste', readOnly: true, value: res.text });
      const copy = h('button', { class: 'btn primary' }, 'Copy to clipboard');
      copy.addEventListener('click', async () => {
        const ok = await navigator.clipboard.writeText(res.text).then(() => true, () => false);
        if (!ok) text.select();
        copy.textContent = ok ? 'Copied' : 'Selected: press Ctrl+C';
      });
      const m = modal(
        scope === 'game' ? 'Whole game, ready for an AI chat' : 'Key moments, ready for an AI chat',
        h(
          'div',
          { class: 'stack' },
          h('p', { class: 'small' }, `${res.count} move${res.count === 1 ? '' : 's'} with the engine's verdicts. Copy it into any AI chat assistant, `,
            'then come back and use Import reply with its whole answer. Also saved to ', h('code', {}, res.path), '.'),
          text,
        ),
        [
          h('button', { class: 'btn ghost', onClick: () => m.close() }, 'Close'),
          h('button', { class: 'btn ghost', onClick: () => { m.close(); importExplanations(); } }, 'Import reply'),
          copy,
        ],
      );
    } catch (err) {
      toast((err as Error).message, { error: true });
    }
  }

  function importExplanations() {
    const text = h('textarea', { class: 'paste', placeholder: '### SUMMARY …\n…\n### KEY <fen>|<move>\nExplanation…' });
    const status = h('div');
    const go2 = h('button', { class: 'btn primary' }, 'Import');
    go2.addEventListener('click', async () => {
      try {
        const res = await api.importExplanations(text.value);
        m.close();
        const parts = [res.imported ? `${res.imported} explanation${res.imported === 1 ? '' : 's'}` : '', res.summaries === 1 ? 'the game summary' : res.summaries ? `${res.summaries} game summaries` : ''];
        toast(`Imported ${parts.filter(Boolean).join(' and ')}`);
        review = await api.review(g.id);
        applyReview();
      } catch (err) {
        fill(status, h('p', { class: 'error-text' }, (err as Error).message));
      }
    });
    const m = modal('Import reply', h('div', { class: 'stack' }, h('p', { class: 'small muted' }, "Paste the assistant's whole reply. Its explanations replace the built-in ones for those moves."), text, status), [
      h('button', { class: 'btn ghost', onClick: () => m.close() }, 'Cancel'),
      go2,
    ]);
    text.focus();
  }

  // ---------- star / tags / notes / delete ----------
  function paintStar() {
    starBtn.classList.toggle('on', g.starred);
    fill(starBtn, icon('star', g.starred));
  }

  const fail = (err: unknown) => toast((err as Error).message, { error: true });

  async function toggleStar() {
    try {
      await api.patch(g.id, { starred: !g.starred });
    } catch (err) {
      return fail(err);
    }
    g.starred = !g.starred;
    paintStar();
  }

  const tagBox = h('div', { class: 'tags' });
  const tagInput = h('input', { class: 'tag-input', placeholder: 'Add tag…', maxLength: 40 });
  tagInput.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter' && tagInput.value.trim()) {
      await saveTags([...g.tags, tagInput.value.trim()]);
      tagInput.value = '';
    }
  });
  async function saveTags(tags: string[]) {
    try {
      g.tags = (await api.patch(g.id, { tags: [...new Set(tags)] })).tags;
    } catch (err) {
      return fail(err);
    }
    paintTags();
  }
  function paintTags() {
    fill(
      tagBox,
      g.tags.map((t) =>
        h('span', { class: 'chip' }, t, h('button', { class: 'chip-x', title: 'Remove', onClick: () => saveTags(g.tags.filter((x) => x !== t)) }, '×')),
      ),
      tagInput,
    );
  }

  const saved = h('span', { class: 'muted small' });
  const notes = h('textarea', { class: 'notes', placeholder: 'What did you learn from this game?', value: g.notes });
  const saveNotes = debounce(async () => {
    try {
      await api.patch(g.id, { notes: notes.value });
    } catch (err) {
      saved.textContent = 'Not saved';
      return fail(err);
    }
    saved.textContent = 'Saved';
    setTimeout(() => (saved.textContent = ''), 1500);
  }, 600);
  notes.addEventListener('input', () => {
    saved.textContent = 'Saving…';
    saveNotes();
  });

  function confirmDelete() {
    const del = h('button', { class: 'btn danger' }, 'Delete');
    const m = modal('Delete this game?', h('p', {}, `${g.white} vs ${g.black} will be removed from your library, with its analysis, notes and tags.`), [
      h('button', { class: 'btn ghost', onClick: () => m.close() }, 'Cancel'),
      del,
    ]);
    del.addEventListener('click', async () => {
      try {
        await api.remove(g.id);
      } catch (err) {
        m.close();
        return fail(err);
      }
      m.close();
      toast('Game deleted');
      location.hash = '#/library';
    });
  }

  const metaRows: [string, string | null][] = [
    ['Event', g.event],
    ['Date', g.date],
    ['Result', [g.result, g.termination].filter(Boolean).join(' · ')],
    ['Opening', [g.eco, g.opening].filter(Boolean).join(' ') || null],
    ['Time control', [g.time_class, g.time_control].filter(Boolean).join(' · ') || null],
    ['Link', g.link],
    ['Left book', g.opening_deviations?.left_book
      ? `${g.opening_deviations.left_book.move}${g.opening_deviations.left_book.by ? ` (${g.opening_deviations.left_book.by})` : ''}` +
        (g.opening_deviations.left_book.book_moves.length ? ` · book: ${g.opening_deviations.left_book.book_moves.join(', ')}` : '')
      : null],
    ['Repertoire', g.opening_deviations?.left_repertoire
      ? `You played ${g.opening_deviations.left_repertoire.move}; your repertoire move is ${g.opening_deviations.left_repertoire.expected}`
      : null],
  ];

  root.append(
    h(
      'header',
      { class: 'page-head' },
      h('a', { class: 'icon-btn', href: '#/library', title: 'Back to library' }, icon('back')),
      h('h1', {}, `${g.white} vs ${g.black}`),
      resultBadge(g),
      starBtn,
      h('div', { class: 'spacer' }),
      accHead,
      h('button', { class: 'btn ghost', onClick: confirmDelete }, icon('trash'), 'Delete'),
    ),
    chipsEl,
    h(
      'div',
      { class: 'game-grid' },
      h(
        'div',
        { class: 'board-col' },
        topBar,
        h('div', { class: 'board-row' }, evalBar, h('div', { class: 'board-wrap' }, boardEl)),
        bottomBar,
        h(
          'div',
          { class: 'controls' },
          h('button', { class: 'icon-btn', title: 'Start (Home)', onClick: () => go(0) }, icon('first')),
          h('button', { class: 'icon-btn', title: 'Previous (←)', onClick: () => go(ply - 1) }, icon('prev')),
          h('button', { class: 'icon-btn', title: 'Next (→)', onClick: () => go(ply + 1) }, icon('next')),
          h('button', { class: 'icon-btn', title: 'End (End)', onClick: () => go(g.moves.length) }, icon('last')),
          h('button', { class: 'icon-btn', title: 'Flip board (f)', onClick: flip }, icon('flip')),
        ),
      ),
      h(
        'div',
        { class: 'side-col review-side' },
        analysisCard,
        moveCard,
        movesCard,
      ),
    ),
    timelineCard,
    h(
      'div',
      { class: 'game-lower' },
      coachCard,
      h(
        'div',
        { class: 'stack' },
        h('section', { class: 'card' }, h('dl', { class: 'meta' }, metaRows.filter(([, v]) => v).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),
        h('section', { class: 'card' }, h('h3', {}, 'Tags'), tagBox),
        h('section', { class: 'card' }, h('div', { class: 'row' }, h('h3', {}, 'Notes'), h('span', { class: 'spacer' }), saved), notes),
      ),
    ),
  );

  cg = Chessground(boardEl, {
    fen: g.start_fen,
    orientation,
    viewOnly: true,
    coordinates: true,
    animation: { duration: 160 },
  });
  resize = watchSize(boardEl, cg);
  paintStar();
  paintTags();
  applyReview();
  poll();

  return {
    onKey(e) {
      const actions: Record<string, () => void> = {
        ArrowLeft: () => go(preview ? ply : ply - 1),
        ArrowRight: () => go(preview ? ply : ply + 1),
        ArrowUp: () => go(0),
        ArrowDown: () => go(g.moves.length),
        Home: () => go(0),
        End: () => go(g.moves.length),
        f: flip,
        s: () => void toggleStar(),
        n: () => analysed() && goNextMistake(),
      };
      const fn = actions[e.key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    },
    destroy() {
      destroyed = true;
      clearTimeout(pollTimer);
      graph?.destroy();
      resize.disconnect();
      destroyBoard(cg);
    },
  };
}
