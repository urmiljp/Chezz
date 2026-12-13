import { api, type Filters, type LessonSummary, type Meta, type Profile, type Weakness } from './api';
import { slot } from './charts';
import type { View } from './main';
import { emptyState, fill, h } from './ui';

let filters: Filters = {};

export async function renderInsights(root: HTMLElement): Promise<View> {
  const [meta, lessonList]: [Meta, LessonSummary[]] = await Promise.all([api.meta(), api.lessons()]);
  const filterBar = h('div', { class: 'filters' });
  const body = h('div', { class: 'stack' });
  root.append(h('header', { class: 'page-head' }, h('h1', {}, 'Insights'), h('span', { class: 'muted' }, 'What costs you the most, from your analysed games')), filterBar, body);

  const select = (key: keyof Filters, label: string, options: [string, string][]) => {
    const s = h('select', { class: filters[key] ? 'active' : '' }, h('option', { value: '' }, label),
      options.map(([v, l]) => h('option', { value: v, selected: filters[key] === v }, l)));
    s.addEventListener('change', () => {
      (filters as Record<string, unknown>)[key] = s.value || undefined;
      void load();
    });
    return s;
  };

  function paintFilters() {
    const from = h('input', { type: 'date', value: filters.date_from ?? '', title: 'From date', class: filters.date_from ? 'active' : '' });
    from.addEventListener('change', () => { filters.date_from = from.value || undefined; void load(); });
    const labelled = (text: string, control: HTMLElement) => h('label', { class: 'filter-field' }, h('span', { class: 'field-label' }, text), control);
    fill(filterBar,
      labelled('Colour', select('color', 'Both colours', [['white', 'As White'], ['black', 'As Black']])),
      labelled('Time control', select('time_class', 'Any', meta.time_classes.map((t) => [t, t[0].toUpperCase() + t.slice(1)]))),
      labelled('Games from', from),
    );
  }

  function lessonFor(w: Weakness): LessonSummary | undefined {
    const byTheme = w.theme ? lessonList.find((l) => l.themes.includes(w.theme!)) : undefined;
    if (byTheme) return byTheme;
    if (w.kind === 'phase' && w.phase === 'opening') return lessonList.find((l) => l.category === 'Opening principles' && !l.completed) ?? lessonList.find((l) => l.category === 'Opening principles');
    if (w.kind === 'phase' && w.phase === 'endgame') return lessonList.find((l) => l.category === 'Endgames' && !l.completed) ?? lessonList.find((l) => l.category === 'Endgames');
    return undefined;
  }

  /** One main action for the row, plus the matching lesson as a plain link. */
  function actions(w: Weakness, first: boolean): { main: HTMLElement | null; lesson: HTMLElement | null } {
    const cls = `btn ${first ? 'primary' : 'ghost'} sm`;
    const l = lessonFor(w);
    const main = w.theme
      ? h('a', { class: cls, href: `#/puzzles?theme=${w.theme}` }, 'Practice')
      : w.kind === 'phase' && w.phase === 'endgame'
        ? h('a', { class: cls, href: '#/play?tab=endgames' }, 'Endgame practice')
        : w.kind === 'opening'
          ? h('a', { class: cls, href: '#/openings' }, 'Drill openings')
          : w.kind === 'time'
            ? h('span', { class: 'muted small' }, 'Spend your time early, on the critical moves.')
            : null;
    return { main, lesson: l ? h('a', { class: 'lesson-link', href: `#/lessons/${l.id}` }, `Lesson: ${l.title}`) : null };
  }

  /** The row's cost in its own unit: tactics count errors a game, phases the errors above your usual rate. */
  function cost(w: Weakness): string {
    if (w.kind === 'tactic') return `${w.score.toFixed(1)} a game`;
    if (w.kind === 'opening') return 'low score';
    return `+${w.score.toFixed(1)} errors a game`;
  }

  /** Horizontal bar; value relative to max. */
  const bar = (value: number, max: number, color = 'var(--accent)') =>
    h('div', { class: 'hbar' }, h('span', { style: `width:${max ? (100 * value) / max : 0}%;background:${color}` }));

  function paint(p: Profile) {
    const s = p.summary;
    if (!s.games) {
      fill(body, emptyState('today', 'No analysed games match', 'Analyze games in the Library (or widen the filters) to build your weakness profile.', [
        h('a', { class: 'btn primary', href: '#/library' }, 'Go to Library'),
      ]));
      return;
    }
    const per = (n: number) => (n / s.games).toFixed(1);
    const games = s.games === 1 ? '1 analysed game' : `${s.games} analysed games`;
    const summary = `Across ${games} your accuracy averages ${s.accuracy != null ? s.accuracy.toFixed(1) : 'unknown'}. `
      + `You make ${per(s.errors)} errors a game, and ${per(s.blunders)} of them are blunders.`;
    const topScore = Math.max(0.01, ...p.weaknesses.map((w) => w.score));
    // The first row that has a practice button gets the primary one.
    const firstAction = p.weaknesses.findIndex((w) => w.theme || w.kind === 'opening' || (w.kind === 'phase' && w.phase === 'endgame'));
    const tacticOf = (w: Weakness) => (w.kind === 'tactic' ? p.tactics.find((t) => t.tag === w.tag) : undefined);
    const costBar = (w: Weakness) => {
      const width = (100 * w.score) / topScore;
      const t = tacticOf(w);
      if (!t || !(t.allowed + t.missed)) return h('div', { class: 'hbar' }, h('span', { style: `width:${width}%;background:var(--accent)` }));
      const share = (n: number) => (width * n) / (t.allowed + t.missed);
      return h('div', { class: 'hbar stacked', title: `${t.allowed} allowed, ${t.missed} missed` },
        h('span', { style: `width:${share(t.allowed)}%;background:${slot(0)}` }),
        h('span', { style: `width:${share(t.missed)}%;background:${slot(1)}` }));
    };

    const maxTag = Math.max(1, ...p.tactics.map((t) => t.allowed + t.missed));
    const tacticRows = p.tactics.filter((t) => t.allowed + t.missed > 0);
    const phaseRate = (ph: Profile['phases'][number]) => (ph.moves ? (100 * ph.errors) / ph.moves : 0);
    const maxPhase = Math.max(1, ...p.phases.map(phaseRate));
    const tRate = (k: 'normal' | 'trouble') => (p.time[k].moves ? (100 * p.time[k].errors) / p.time[k].moves : 0);
    const maxT = Math.max(1, tRate('normal'), tRate('trouble'));

    fill(
      body,
      h('p', { class: 'insight-summary' }, summary),
      h('section', { class: 'card' },
        h('div', { class: 'row gap' }, h('h3', {}, 'What costs you the most'), h('span', { class: 'spacer' }),
          p.tactics.length ? h('div', { class: 'legend' }, h('span', {}, h('i', { style: `background:${slot(0)}` }), 'Allowed'),
            h('span', {}, h('i', { style: `background:${slot(1)}` }), 'Missed')) : null),
        p.weaknesses.length
          ? h('ol', { class: 'cost-list' }, p.weaknesses.map((w, i) => {
              const a = actions(w, i === firstAction);
              return h('li', { class: 'cost-row' },
                h('span', { class: 'cost-rank' }, String(i + 1)),
                h('div', { class: 'cost-text' }, h('strong', {}, w.label), h('span', { class: 'muted small' }, w.detail), a.lesson),
                h('div', { class: 'cost-bar' }, costBar(w)),
                h('span', { class: 'cost-num' }, cost(w)),
                h('div', { class: 'cost-action' }, a.main));
            }))
          : h('p', { class: 'muted' }, 'No clear weakness yet. Analyze more games for a sharper picture.')),
      h('div', { class: 'insight-grid' },
        h('section', { class: 'card' }, h('h3', {}, 'Tactics'),
          h('div', { class: 'legend' }, h('span', {}, h('i', { style: `background:${slot(0)}` }), 'Allowed (opponent could punish)'),
            h('span', {}, h('i', { style: `background:${slot(1)}` }), 'Missed (you could have played it)')),
          tacticRows.length
            ? h('table', { class: 'bars' }, tacticRows.map((t) => h('tr', { title: `${t.label}: ${t.allowed} allowed, ${t.missed} missed` },
                h('td', {}, t.label),
                h('td', { class: 'w100' }, h('div', { class: 'hbar stacked' },
                  h('span', { style: `width:${(100 * t.allowed) / maxTag}%;background:${slot(0)}` }),
                  h('span', { style: `width:${(100 * t.missed) / maxTag}%;background:${slot(1)}` }))),
                h('td', { class: 'num' }, `${t.allowed} / ${t.missed}`))))
            : h('p', { class: 'muted small' }, 'No tactical motifs found in your errors.')),
        h('section', { class: 'card' }, h('h3', {}, 'Game phase'), h('p', { class: 'muted small' }, 'Errors per 100 of your moves, book moves left out'),
          h('table', { class: 'bars' }, p.phases.map((ph) => h('tr', { title: `${ph.moves} moves, ${ph.errors} errors` },
            h('td', {}, ph.phase[0].toUpperCase() + ph.phase.slice(1)),
            h('td', { class: 'w100' }, bar(phaseRate(ph), maxPhase)),
            h('td', { class: 'num' }, ph.moves ? phaseRate(ph).toFixed(1) : '–'))))),
        h('section', { class: 'card' }, h('h3', {}, 'Time pressure'), h('p', { class: 'muted small' }, 'Errors per 100 moves, with and without time trouble'),
          h('table', { class: 'bars' }, (['normal', 'trouble'] as const).map((k) => h('tr', { title: `${p.time[k].moves} moves, ${p.time[k].errors} errors` },
            h('td', {}, k === 'normal' ? 'Enough time' : 'Low clock'),
            h('td', { class: 'w100' }, bar(tRate(k), maxT)),
            h('td', { class: 'num' }, p.time[k].moves ? tRate(k).toFixed(1) : '–'))))),
      ),
      h('section', { class: 'card' }, h('h3', {}, 'Openings'),
        h('table', { class: 'games compact' },
          h('thead', {}, h('tr', {}, ['Opening', 'Games', 'Score', 'Accuracy', 'Blunders / game'].map((t) => h('th', {}, t)))),
          h('tbody', {}, p.openings.map((o) => h('tr', { onClick: () => (location.hash = '#/library'), title: 'Open the Library' },
            h('td', {}, o.name), h('td', {}, String(o.games)),
            h('td', {}, o.score != null ? `${o.score}%` : '–'),
            h('td', {}, o.accuracy != null ? o.accuracy.toFixed(1) : '–'),
            h('td', {}, o.blunders != null ? o.blunders.toFixed(1) : '–')))))),
    );
  }

  async function load() {
    paintFilters();
    paint(await api.weakness(filters));
  }

  await load();
  return {};
}
