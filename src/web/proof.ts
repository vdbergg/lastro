import type { Ratio } from '../evaluation/scoreboard';
import type { Translate } from './i18n';

export function renderRatio(t: Translate, ratio: Ratio | null): string {
  return ratio ? t('proof.ratio', { hits: ratio.hits, total: ratio.total }) : t('proof.unmeasured');
}
