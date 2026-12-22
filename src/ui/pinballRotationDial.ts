export interface PinballRotationDialState { readonly partId: number; readonly startDeg: number; readonly currentDeg: number; }
export interface PinballRotationDialFinish { readonly state: null; readonly restoreDeg?: number; readonly committedDeg?: number; }

export function beginRotationDial(partId: number, startDeg: number): PinballRotationDialState {
  const normalized = ((Math.round(startDeg) % 360) + 360) % 360;
  return { partId, startDeg: normalized, currentDeg: normalized };
}

export function finishRotationDial(state: PinballRotationDialState, cancelled: boolean): PinballRotationDialFinish {
  return cancelled ? { state: null, restoreDeg: state.startDeg } : { state: null, committedDeg: state.currentDeg };
}

export function rotationDialAngle(clientX: number, clientY: number, centerX: number, centerY: number): number {
  const degrees = Math.atan2(clientY - centerY, clientX - centerX) * 180 / Math.PI;
  return (Math.round(degrees) + 360) % 360;
}

export function snapRotationDialAngle(degrees: number, step = 15): number {
  const normalized = ((Math.round(degrees) % 360) + 360) % 360;
  return ((Math.round(normalized / Math.max(1, step)) * Math.max(1, step)) % 360 + 360) % 360;
}

export function updateRotationDial(state: PinballRotationDialState, degrees: number, snap: boolean): PinballRotationDialState {
  const normalized = ((Math.round(degrees) % 360) + 360) % 360;
  return { ...state, currentDeg: snap ? snapRotationDialAngle(normalized) : normalized };
}
