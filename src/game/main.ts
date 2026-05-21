import Phaser from 'phaser';
import Boot from '../scenes/Boot';
import Preloader from '../scenes/Preloader';
import Game from '../scenes/Game';
import GameOver from '../scenes/GameOver';
import LevelClear from '../scenes/LevelClear';
import { GAME_CONFIG } from '../config/gameConfig';

export function StartGame(parent: string): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    ...GAME_CONFIG,
    parent,
    scene: [Boot, Preloader, Game, GameOver, LevelClear],
  };

  return new Phaser.Game(config);
}

export default StartGame;
