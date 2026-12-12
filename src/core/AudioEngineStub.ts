export type AudioEvent = 'TARGET_EXCISED' | 'HEART_LOST' | 'ROUND_START' | 'ROUND_END';

/** Audio remains a no-op integration surface for the scaffold. */
export class AudioEngineStub {
  play(event: AudioEvent): void {
    // Intentionally silent until an audio implementation is selected.
    void event;
  }
}
