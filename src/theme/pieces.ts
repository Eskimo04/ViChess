import { PIECE_IMAGES, PIECE_SET_IDS, type PieceCode, type PieceSetId } from './pieceSets.generated';

export { PIECE_IMAGES, PIECE_SET_IDS };
export type { PieceCode, PieceSetId };

export const DEFAULT_PIECE_SET: PieceSetId = 'cburnett';

export const getPieceImage = (set: string, code: PieceCode) =>
  (PIECE_IMAGES[set as PieceSetId] ?? PIECE_IMAGES[DEFAULT_PIECE_SET])[code];

export const pieceSetName = (id: string): string =>
  id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

/** Authors and licenses of the piece sets (from Chesskit's COPYING.md). */
export const PIECE_SET_CREDITS: Record<string, { author: string; license: string }> = {
  alpha: { author: 'Eric Bentzen', license: 'Free for personal non-commercial use' },
  anarcandy: { author: 'caderek', license: 'CC BY-NC-SA 4.0' },
  caliente: { author: 'avi', license: 'CC BY-NC-SA 4.0' },
  california: { author: 'Jerry S.', license: 'CC BY-NC-SA 4.0' },
  cardinal: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  cburnett: { author: 'Colin M.L. Burnett', license: 'GPLv2+' },
  celtic: { author: 'Maurizio Monge', license: 'MIT' },
  chess7: { author: 'Style-7', license: 'Freeware' },
  chessnut: { author: 'Alexis Luengas', license: 'Apache 2.0' },
  chicago: { author: 'Benjamin Friedrich', license: 'CC BY-ND 4.0' },
  companion: { author: 'David L. Brown', license: 'Freeware' },
  cooke: { author: 'fejfar', license: 'CC BY-NC-SA 4.0' },
  dubrovny: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  fantasy: { author: 'Maurizio Monge', license: 'MIT' },
  firi: { author: 'James Faure', license: 'CC BY 4.0' },
  fresca: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  gioco: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  governor: { author: 'Distributed with Lichess', license: 'See the Lichess COPYING file' },
  horsey: { author: 'cham, michael1241', license: 'CC BY-NC-SA 4.0' },
  icpieces: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  iowa: { author: 'Benjamin Friedrich', license: 'CC BY-ND 4.0' },
  'kiwen-suwi': { author: 'neverRare', license: 'CC BY 4.0' },
  kosal: { author: 'Distributed with Lichess', license: 'See the Lichess COPYING file' },
  leipzig: { author: 'Armando Hernandez Marroquin', license: 'Freeware' },
  letter: { author: 'usolando', license: 'AGPLv3+' },
  maestro: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  merida: { author: 'Armando Hernandez Marroquin', license: 'GPLv2+' },
  monarchy: { author: 'slither77', license: 'CC BY-NC-SA 4.0' },
  mpchess: { author: 'Maxime Chupin', license: 'GPLv3+' },
  oslo: { author: 'Benjamin Friedrich', license: 'CC BY-ND 4.0' },
  pirouetti: { author: 'pirouetti', license: 'AGPLv3+' },
  pixel: { author: 'therealqtpi', license: 'AGPLv3+' },
  reillycraig: { author: 'Reilly Craig', license: 'Used with Lichess permission' },
  rhosgfx: { author: 'RhosGFX', license: 'CC0 1.0' },
  riohacha: { author: 'Unknown', license: 'Unspecified' },
  shapes: { author: 'flugsio', license: 'CC BY-SA 4.0' },
  spatial: { author: 'Maurizio Monge', license: 'MIT' },
  staunty: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  symmetric: { author: 'Arcticpenguins', license: 'Used with Lichess permission' },
  tatiana: { author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  xkcd: { author: 'Randall Munroe', license: 'CC BY-NC-SA 2.5' },
};
