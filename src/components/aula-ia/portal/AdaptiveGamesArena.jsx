import { useState, useMemo, useRef, useEffect } from 'react';
import { getPackageGames, GAME_TYPES } from '../../../lib/aulaGames';
import { smoothScrollToElement } from '../../../lib/motionCraft';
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
  const shellRef = useRef(null);
  const tabsRef = useRef(null);
  const isProgrammaticTabsScrollRef = useRef(false);
  const tabsProgrammaticTimerRef = useRef(null);
  const tabsSnapTimerRef = useRef(null);

  const safeIdx = Math.min(activeGameIdx, Math.max(0, games.length - 1));
  const activeGame = games[safeIdx];
  const completedIds = isMirrorPreview ? [] : activity?.gamesCompleted || [];

  useEffect(() => {
    const tabsEl = tabsRef.current;
    if (!tabsEl || typeof window === 'undefined' || window.innerWidth > 768) return;
    const activeTab = tabsEl.querySelectorAll('.aia-game-tab')[safeIdx];
    if (!activeTab) return;

    const tabsRect = tabsEl.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    const padLeft = parseFloat(window.getComputedStyle(tabsEl).paddingLeft) || 2;
    const targetLeft = Math.max(0, tabsEl.scrollLeft + (tabRect.left - tabsRect.left) - padLeft);

    isProgrammaticTabsScrollRef.current = true;
    if (tabsProgrammaticTimerRef.current) clearTimeout(tabsProgrammaticTimerRef.current);
    tabsEl.scrollTo({ left: targetLeft, behavior: 'smooth' });
    tabsProgrammaticTimerRef.current = setTimeout(() => {
      isProgrammaticTabsScrollRef.current = false;
    }, 420);

    return () => {
      if (tabsProgrammaticTimerRef.current) clearTimeout(tabsProgrammaticTimerRef.current);
    };
  }, [safeIdx]);

  useEffect(() => {
    return () => {
      if (tabsSnapTimerRef.current) clearTimeout(tabsSnapTimerRef.current);
      if (tabsProgrammaticTimerRef.current) clearTimeout(tabsProgrammaticTimerRef.current);
    };
  }, []);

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

  const scrollArenaIntoView = () => {
    if (!shellRef.current || typeof window === 'undefined') return;
    const isMobile = window.innerWidth <= 768;
    const isStandaloneStudent = Boolean(shellRef.current.closest('.aia-student-scroll-viewport'));
    const mobileHeader = isMobile && !isStandaloneStudent ? document.querySelector('.mobile-top-bar') : null;
    const headerBottom = mobileHeader ? mobileHeader.getBoundingClientRect().bottom : 56;
    const desiredOffset = isStandaloneStudent
      ? 10
      : isMobile
        ? Math.max(66, Math.round(headerBottom) + 10)
        : 14;
    const rect = shellRef.current.getBoundingClientRect();

    if (isMobile || rect.top < desiredOffset || rect.top > window.innerHeight * 0.45) {
      smoothScrollToElement(shellRef.current, {
        offset: desiredOffset,
        duration: 0.34
      });
    }
  };

  const selectGame = (idx, { scrollToTopOfShell = false } = {}) => {
    if (idx < 0 || idx >= games.length) return;
    setActiveGameIdx(idx);
    if (scrollToTopOfShell) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => scrollArenaIntoView());
      });
    }
  };

  const handleGoPrevGame = () => {
    selectGame(safeIdx - 1, { scrollToTopOfShell: true });
  };

  const handleGoNextGame = () => {
    if (safeIdx < games.length - 1) {
      selectGame(safeIdx + 1, { scrollToTopOfShell: true });
    } else if (onCompleteGames) {
      onCompleteGames();
    }
  };

  const handleTabsScroll = () => {
    if (
      isProgrammaticTabsScrollRef.current ||
      typeof window === 'undefined' ||
      window.innerWidth > 768
    ) {
      return;
    }
    if (tabsSnapTimerRef.current) clearTimeout(tabsSnapTimerRef.current);
    tabsSnapTimerRef.current = setTimeout(() => {
      const tabsEl = tabsRef.current;
      if (!tabsEl || isProgrammaticTabsScrollRef.current) return;
      const tabEls = tabsEl.querySelectorAll('.aia-game-tab');
      if (!tabEls.length) return;
      const tabsRect = tabsEl.getBoundingClientRect();
      const padLeft = parseFloat(window.getComputedStyle(tabsEl).paddingLeft) || 2;
      const anchorLeft = tabsRect.left + padLeft;

      let closestIdx = safeIdx;
      let minDist = Infinity;
      tabEls.forEach((tabEl, idx) => {
        const dist = Math.abs(tabEl.getBoundingClientRect().left - anchorLeft);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });

      if (closestIdx !== safeIdx) {
        setActiveGameIdx(closestIdx);
      }
    }, 130);
  };

  return (
    <div ref={shellRef} className="aia-media-surface">
      {/* Cabecera con tipo de juego y progreso */}
      <div className="aia-media-header">
        <div className="aia-media-title-group">
          <span className="aia-step-pill">PASO 04 · Juegos Didácticos</span>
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
      <div
        ref={tabsRef}
        className="aia-games-tabs"
        role="tablist"
        aria-label="Juegos adaptativos"
        onScroll={handleTabsScroll}
      >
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
            onClick={handleGoPrevGame}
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
            <span>Volver a Infografía</span>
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
