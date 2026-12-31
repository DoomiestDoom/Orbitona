import { useRef, type MouseEvent, type PointerEvent } from 'react';

export function useFinderBackdrop(close: () => void) {
  const backdropPress = useRef(false);
  return {
    onPointerDown(e: PointerEvent<HTMLDialogElement>) {
      // Dragging from the search field to the backdrop can click the dialog.
      backdropPress.current = e.button === 0 && e.target === e.currentTarget;
    },
    onClick(e: MouseEvent<HTMLDialogElement>) {
      // Wait for the click so the tap can't reach the scene underneath.
      const pressedOnBackdrop = backdropPress.current;
      backdropPress.current = false;
      if (pressedOnBackdrop && e.target === e.currentTarget) close();
    },
  };
}
