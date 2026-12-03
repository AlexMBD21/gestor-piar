import { useState, useMemo } from 'react';
import { getPackageGames, GAME_TYPES } from '../../../lib/aulaGames';
import { useAulaIa } from '../../../context/AulaIaContext';
import MemoryGameBoard from '../games/MemoryGameBoard';
import OrderStepsBoard from '../games/OrderStepsBoard';
import CrosswordGameBoard from '../games/CrosswordGameBoard';
import FillSentenceBoard from '../games/FillSentenceBoard';

export default function AdaptiveGamesArena({
  pkg,
  activity,
  isMirrorPreview = false,
  fullscreenButton = null,
  onBackToVideo,
  onCompleteGames
}) {
  const { recordGameTelemetry } = useAulaIa();
  const games = useMemo(() => getPackageGames(pkg), [pkg]);
  const [activeGameIdx, setActiveGameIdx] = useState(0);

  const safeIdx = Math.min(activeGameIdx, Math.max(0, games.length - 1));
  const activeGame = games[safeIdx];
  const completedIds = isMirrorPreview ? [] : activity?.gamesCompleted || [];

  if (!activeGame) return null;

  const meta = GAME_TYPES[activeGame.type] || GAME_TYPES.memory;
  const completedCount = completedIds.filter((id) => games.some((g) => g.id === id)).length;
  const gameStorageKey =
    !isMirrorPreview && pkg?.id && activeGame?.id
      ? `piar_game_state_${pkg.id}_${activeGame.id}`
      : null;

  const handleGameWon = (addedSeconds = 10, scoreData = null) => {
    if (isMirrorPreview) return;
    const gameLabel = activeGame.type === 'memory' ? 'Une Parejas' : meta.label;
    recordGameTelemetry(pkg.id, {
      gameId: activeGame.id,
      gameLabel,
      totalGames: games.length,
      addedSeconds,
      completed: true,
      score: scoreData?.score ?? null,
      total: scoreData?.total ?? null
    });
  };

  const handleGoNextGame = () => {
    if (safeIdx < games.length - 1) {
      setActiveGameIdx(safeIdx + 1);
    } else if (onCompleteGames) {
      onCompleteGames();
    }
  };

  return (
    <div className="aia-media-surface">
      {/* Cabecera con tipo de juego y progreso */}
      <div className="aia-media-header">
        <div className="aia-media-title-group">
          <span className="aia-step-pill">PASO 03 · Juegos Didácticos</span>
          <span className="aia-badge-soft">{meta.skill}</span>
        </div>

        <div className="aia-media-header-right">
          <div className="aia-telemetry-chip">
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
              sports_esports
            </span>
            <span className="aia-tabular">
              Juegos realizados: {completedCount}/{games.length}
            </span>
          </div>
          {fullscreenButton}
        </div>
      </div>

      {/* Selector entre los juegos generados */}
      <div className="aia-games-tabs" role="tablist" aria-label="Juegos adaptativos">
        {games.map((g, idx) => {
          const gMeta = GAME_TYPES[g.type] || GAME_TYPES.memory;
          const tabLabel = g.type === 'memory' ? 'Une Parejas' : gMeta.label;
          const isCurrent = idx === safeIdx;
          const isDone = completedIds.includes(g.id);
          const gScore = activity?.gamesScores?.[g.id];
          const isPerfect = isDone && (!gScore || gScore.percentage >= 100);
          const isNeedsPractice = isDone && gScore && gScore.percentage < 100;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGameIdx(idx)}
              className={`aia-game-tab ${isCurrent ? 'active' : ''} ${
                isPerfect ? 'done' : isNeedsPractice ? 'practiced' : ''
              }`}
              title={
                isPerfect
                  ? '¡Excelente! Completado al 100%'
                  : isNeedsPractice
                    ? 'Actividad realizada (puedes volver a practicar para mejorar)'
                    : 'Pendiente por realizar'
              }
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                {gMeta.icon}
              </span>
              <span className="aia-game-tab-label">{tabLabel}</span>
              {isPerfect && <span className="aia-game-done-check">✓</span>}
              {isNeedsPractice && (
                <span className="material-symbols-outlined aia-game-practiced-icon">
                  autorenew
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Escenario del juego activo */}
      <div className="aia-game-stage aia-stage-scroll-body">
        <div className="aia-game-stage-header">
          <h3 className="aia-slide-heading">{activeGame.title}</h3>
          <p className="aia-game-instructions">
            {activeGame.type === 'memory'
              ? 'Relaciona cada idea del tema con su llave clave. Tu progreso se guarda automáticamente.'
              : activeGame.instructions}
          </p>
        </div>

        {activeGame.type === 'memory' && (
          <MemoryGameBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            onWin={handleGameWon}
          />
        )}
        {activeGame.type === 'order' && (
          <OrderStepsBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            isRecorded={completedIds.includes(activeGame.id)}
            onWin={handleGameWon}
          />
        )}
        {activeGame.type === 'crossword' && (
          <CrosswordGameBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            isRecorded={completedIds.includes(activeGame.id)}
            onWin={handleGameWon}
          />
        )}
        {activeGame.type === 'fill' && (
          <FillSentenceBoard
            key={`${pkg.id}-${activeGame.id}`}
            storageKey={gameStorageKey}
            game={activeGame}
            isRecorded={completedIds.includes(activeGame.id)}
            onWin={handleGameWon}
          />
        )}
      </div>

      {/* Navegación paso a paso por los juegos y al final paso al Examen */}
      <div className="aia-slide-footer">
        {safeIdx > 0 ? (
          <button
            type="button"
            className="aia-btn-secondary"
            onClick={() => setActiveGameIdx((idx) => Math.max(0, idx - 1))}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_back
            </span>
            <span>Juego anterior</span>
          </button>
        ) : onBackToVideo ? (
          <button type="button" className="aia-btn-secondary" onClick={onBackToVideo}>
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_back
            </span>
            <span>Volver a Video</span>
          </button>
        ) : (
          <span className="aia-slide-footer-spacer" aria-hidden="true" />
        )}

        <span className="aia-slide-counter aia-tabular">
          Juego {safeIdx + 1} de {games.length} ·{' '}
          {completedCount === games.length
            ? '✓ Todos realizados'
            : `${completedCount}/${games.length} realizados`}
        </span>

        {safeIdx < games.length - 1 ? (
          <button type="button" className="aia-btn-primary" onClick={handleGoNextGame}>
            <span>Siguiente juego</span>
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_forward
            </span>
          </button>
        ) : (
          onCompleteGames && (
            <button type="button" className="aia-btn-primary" onClick={onCompleteGames}>
              <span>Pasar a Mi Examen de Refuerzo</span>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                quiz
              </span>
            </button>
          )
        )}
      </div>
    </div>
  );
}
