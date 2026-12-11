import { initLanguage } from './i18n.js?v=7.4.4';
await initLanguage();
import { TrafficRenderer } from './renderer3d.js?v=7.4.4-studio-release1-20261211';
window.createTrafficRenderer=canvas=>new TrafficRenderer(canvas);
await import('./mayor-core.js?v=optional-mayor-20261204');
await import('./game.js?v=7.4.4-studio-auth3-20261211');
await import('./member.js?v=7.4-preview-qa-1983caf');
await import('./simple-account.js?v=7.4-preview-qa-1983caf');
await import('./save-storage.js?v=legacy-save-off-20261110');




await import('./developer-chat.js?v=7.4-preview16');
