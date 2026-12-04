/**
 * Einstiegspunkt: Plattform (CrazyGames oder lokal) initialisieren, Welt laden, Titelbildschirm zeigen.
 */
import { createPlatform } from './platform/CrazyGamesPlatform';
import { Game } from './core/Game';

async function boot(): Promise<void> {
  const fill = document.getElementById('loading-fill') as HTMLDivElement;
  const text = document.getElementById('loading-text') as HTMLDivElement;
  const screen = document.getElementById('loading-screen') as HTMLDivElement;
  const progress = (p: number, label: string) => {
    fill.style.width = `${Math.round(p * 100)}%`;
    text.textContent = label;
  };

  progress(0.02, 'Verbinde ...');
  const platform = await createPlatform();
  platform.loadingStart();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui-root') as HTMLDivElement;

  let game: Game;
  try {
    game = new Game(canvas, uiRoot, platform);
  } catch (err) {
    console.error(err);
    text.textContent = 'WebGL wird von diesem Browser oder Gerät nicht unterstützt.';
    return;
  }

  // Nur im Entwicklungsmodus: Zugriff über die Browser-Konsole (window.__game)
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;

  await game.load(progress);
  platform.loadingStop();
  screen.classList.add('hidden');
  setTimeout(() => screen.remove(), 600);
  game.showTitle();
}

boot().catch((err) => {
  console.error('[Boot] Fehler beim Start', err);
  const text = document.getElementById('loading-text');
  if (text) text.textContent = 'Fehler beim Laden. Bitte Seite neu laden.';
});
