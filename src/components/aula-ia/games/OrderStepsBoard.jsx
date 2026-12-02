import { useState, useEffect, useMemo, useRef } from 'react';
import { shuffleArray } from '../../../lib/aulaGames';
import { loadGameState, saveGameState } from './gameStorage';

export default function OrderStepsBoard({ storageKey, game, isRecorded, onWin }) {
  const saved = useMemo(() => loadGameState(storageKey, {}), [storageKey]);
  const initialSteps = useMemo(() => {
    const source = game.steps || [];
    if (
      Array.isArray(saved.ordered) &&
      saved.ordered.length === source.length &&
      saved.ordered.every((s) => source.includes(s))
    ) {
      return saved.ordered;
    }
    if (source.length < 2) return [...source];
    const shuffled = shuffleArray(source);
    if (shuffled.every((s, idx) => s === source[idx])) {
      return [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  }, [game.steps, saved.ordered]);

  const [ordered, setOrdered] = useState(initialSteps);
  const [checked, setChecked] = useState(Boolean(saved.checked));
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const correctCount = ordered.filter((s, idx) => s === game.steps?.[idx]).length;
  const allCorrect = ordered.length > 0 && correctCount === ordered.length;
  const wonRef = useRef(Boolean(isRecorded));

  useEffect(() => {
    saveGameState(storageKey, { ordered, checked });
  }, [storageKey, ordered, checked]);

  useEffect(() => {
    if (checked && !isRecorded && !wonRef.current) {
      wonRef.current = true;
      onWin(12, { score: correctCount, total: ordered.length });
    }
  }, [checked, isRecorded, correctCount, ordered.length, onWin]);

  const moveStep = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    setOrdered((prev) => {
      const next = [...prev];
      [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
      return next;
    });
    setChecked(false);
  };

  const reorderStep = (fromIdx, toIdx) => {
    if (
      fromIdx === null ||
      toIdx === null ||
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= ordered.length ||
      toIdx >= ordered.length
    ) {
      return;
    }
    setOrdered((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setChecked(false);
  };

  const handleDragStart = (e, idx) => {
    setDraggedIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (e, idx) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== idx) {
      setDragOverIdx(idx);
    }
  };

  const handleDrop = (e, targetIdx) => {
    e.preventDefault();
    const fromIdx = draggedIdx !== null ? draggedIdx : Number(e.dataTransfer.getData('text/plain'));
    if (!Number.isNaN(fromIdx)) {
      reorderStep(fromIdx, targetIdx);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleCheck = () => {
    setChecked(true);
    wonRef.current = true;
    onWin(12, { score: correctCount, total: ordered.length });
  };

  const handleReshuffle = () => {
    wonRef.current = false;
    setChecked(false);
    setDraggedIdx(null);
    setDragOverIdx(null);
    setOrdered(shuffleArray(game.steps || []));
  };

  return (
    <div className="aia-game-board-wrap">
      <div className="aia-game-status-strip">
        <span>
          Arrastra con el mouse o usa las flechas para ordenar del <strong>1</strong> al{' '}
          <strong>{ordered.length}</strong> y pulsa <strong>Comprobar Orden</strong>
        </span>
        <div className="aia-game-inline-actions">
          <button type="button" className="aia-btn-secondary aia-btn-sm" onClick={handleReshuffle}>
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>shuffle</span>
            <span>Mezclar</span>
          </button>
          <button type="button" className="aia-btn-primary aia-btn-sm" onClick={handleCheck}>
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>fact_check</span>
            <span>Comprobar Orden</span>
          </button>
        </div>
      </div>

      {checked && (
        <div className={allCorrect ? 'aia-game-win-banner aia-game-win-spread' : 'aia-game-hint-banner'}>
          <div className="aia-game-win-text">
            <span className="material-symbols-outlined">
              {allCorrect ? 'emoji_events' : 'lightbulb'}
            </span>
            <span>
              {allCorrect
                ? '¡Secuencia perfecta! Dominaste el orden lógico paso a paso.'
                : `Tienes ${correctCount} de ${ordered.length} pasos en su lugar exacto. Ajusta los resaltados en ámbar y vuelve a comprobar.`}
            </span>
          </div>
        </div>
      )}

      <div className="aia-order-list">
        {ordered.map((stepText, idx) => {
          const isRightSpot = checked && stepText === game.steps?.[idx];
          const isWrongSpot = checked && !isRightSpot;
          const isDragging = draggedIdx === idx;
          const isDragOver = dragOverIdx === idx && draggedIdx !== null && draggedIdx !== idx;
          return (
            <div
              key={`${idx}-${stepText.slice(0, 12)}`}
              draggable
              onDragStart={(e) => handleDragStart(e, idx)}
              onDragOver={(e) => handleDragOver(e, idx)}
              onDragLeave={() => {
                if (dragOverIdx === idx) setDragOverIdx(null);
              }}
              onDrop={(e) => handleDrop(e, idx)}
              onDragEnd={handleDragEnd}
              className={`aia-order-row ${isRightSpot ? 'correct' : ''} ${
                isWrongSpot ? 'wrong' : ''
              } ${isDragging ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''}`}
            >
              <span
                className="aia-order-drag-handle"
                title="Arrastra para mover este paso"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined">drag_indicator</span>
              </span>
              <span className="aia-order-num aia-tabular">{idx + 1}</span>
              <span className="aia-order-text">{stepText}</span>
              <div className="aia-order-arrows">
                <button
                  type="button"
                  className="aia-order-arrow-btn"
                  onClick={() => moveStep(idx, -1)}
                  disabled={idx === 0}
                  title="Subir paso"
                  aria-label={`Subir paso ${idx + 1}`}
                >
                  <span className="material-symbols-outlined">arrow_upward</span>
                </button>
                <button
                  type="button"
                  className="aia-order-arrow-btn"
                  onClick={() => moveStep(idx, 1)}
                  disabled={idx === ordered.length - 1}
                  title="Bajar paso"
                  aria-label={`Bajar paso ${idx + 1}`}
                >
                  <span className="material-symbols-outlined">arrow_downward</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
