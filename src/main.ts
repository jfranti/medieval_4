import { boot } from './ui';
import { Game } from './model';
{
  const w = window as any;
  const go = (d?: unknown) => boot(d && typeof d === 'object' && (d as Game).chars ? d as Game : undefined);
  if (w.claude?.hot?.ready) w.claude.hot.ready(go); else go(w.claude?.hot?.data);
}
