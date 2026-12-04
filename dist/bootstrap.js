import { initLanguage } from './i18n.js?v=7.4-preview14-traffic';
await initLanguage();
import { TrafficRenderer } from './renderer3d.js?v=7.3';
window.createTrafficRenderer=canvas=>new TrafficRenderer(canvas);
await import('./mayor-core.js?v=optional-mayor-20261204');
await import('./game.js?v=7.4-preview14-traffic');
await import('./member.js?v=event-activity-20261128');
await import('./simple-account.js?v=legacy-save-off-20261110');
await import('./save-storage.js?v=legacy-save-off-20261110');




await import('./developer-chat.js?v=manual-chat-20261128');
