import { useEffect, useRef } from 'react';
import {
  ChessScene3D,
  type BoardPieceState,
  type CameraPreset,
  type MoveAnimationSpec,
} from '../three/ChessScene3D';
import type { BoardThemeId } from '../three/textures';

interface ChessCanvasProps {
  pieces: BoardPieceState[];
  lastAnimation: MoveAnimationSpec | null;
  animationSeq: number;
  selectedSquare: string | null;
  legalTargets: { to: string; isCapture: boolean }[];
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  hintMove: { from: string; to: string } | null;
  themeId: BoardThemeId;
  cameraPreset: CameraPreset;
  cameraPresetSeq: number;
  onSquareClick: (square: string) => void;
}

export function ChessCanvas({
  pieces,
  lastAnimation,
  animationSeq,
  selectedSquare,
  legalTargets,
  lastMove,
  checkSquare,
  hintMove,
  themeId,
  cameraPreset,
  cameraPresetSeq,
  onSquareClick,
}: ChessCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChessScene3D | null>(null);
  const clickCbRef = useRef(onSquareClick);
  clickCbRef.current = onSquareClick;

  const initialPiecesRef = useRef(pieces);

  // Mount Three.js scene ONCE in isolated ref container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new ChessScene3D(el, (sq) => clickCbRef.current(sq));
    scene.syncBoard(initialPiecesRef.current);
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync pieces & play realistic animations when move sequence increments
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.syncBoard(pieces, lastAnimation ?? undefined);
  }, [pieces, lastAnimation, animationSeq]);

  // Update visual selection, legal move markers, check ring & coach hint highlights
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setHighlights({
      selectedSquare,
      legalTargets,
      lastMove,
      checkSquare,
      hintMove,
    });
  }, [selectedSquare, legalTargets, lastMove, checkSquare, hintMove]);

  // Switch board & piece finish theme dynamically
  useEffect(() => {
    sceneRef.current?.setTheme(themeId);
  }, [themeId]);

  // Smoothly damp camera to chosen preset
  useEffect(() => {
    sceneRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset, cameraPresetSeq]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full select-none touch-none"
      aria-label="3D Chess Board Viewport"
    />
  );
}
