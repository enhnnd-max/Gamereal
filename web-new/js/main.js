import { register, start } from './scenes.js';
import { audio } from './audio.js';
import { settings } from './settings.js';
import { loadingScreen } from './screens/loading.js';
import { mainMenu } from './screens/main_menu.js';
import { soonScreen } from './screens/soon.js';
import { playMenu } from './screens/play_menu.js';
import { optionsMenu } from './screens/options_menu.js';
import { creditsMenu } from './screens/credits_menu.js';
import { landListing } from './screens/land_listing.js';
import { characterCreation } from './screens/character_creation.js';
import { characterCustomization } from './screens/character_customization.js';

// Mise à l'échelle de la scène 1920x1080 (la plus petite des deux échelles, comme « expand » dans Godot).
function fit() {
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  document.documentElement.style.setProperty('--s', s);
  const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
  document.getElementById('rotate').style.display = portrait ? 'flex' : 'none';
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', fit);
fit();

// Le son ne démarre qu'après un premier geste (obligatoire sur iPhone).
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, { capture: true });
window.addEventListener('keydown', unlock, { capture: true });
window.addEventListener('pagehide', () => settings.save());

register('loading', loadingScreen);
register('main_menu', mainMenu);
register('play_menu', playMenu);
register('options_menu', optionsMenu);
register('credits_menu', creditsMenu);
register('land_listing', landListing);
register('character_creation', characterCreation);
register('character_customization', characterCustomization);
// Écran des prochaines étapes (provisoire).
register('game', soonScreen('JEU'));

start('loading');
