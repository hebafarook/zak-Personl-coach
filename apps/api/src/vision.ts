/**
 * Workout photo reader. Reads a photo of a finished workout (machine display, whiteboard,
 * notebook, watch screen) into structured sets. Phase 1 ships a stand-in that pre-fills the
 * planned prescription so the user can correct it; an AI vision provider can implement the
 * same interface once a key is configured.
 */
export interface PlannedItem { exerciseId: string; sets: number; reps: number; timed: boolean; loadKg: number | null }

export interface ReadSet { reps: number; seconds?: number; loadKg: number | null }
export interface ReadEntry { exerciseId: string; sets: ReadSet[] }

export interface PhotoReading {
  provider: string;
  confidence: 'low' | 'medium' | 'high';
  entries: ReadEntry[];
  notes: string[];
}

export interface WorkoutPhotoReader {
  read(image: Buffer, mimeType: string, plan: PlannedItem[]): Promise<PhotoReading>;
}

export class PlanPrefillReader implements WorkoutPhotoReader {
  async read(_image: Buffer, _mimeType: string, plan: PlannedItem[]): Promise<PhotoReading> {
    return {
      provider: 'plan_prefill',
      confidence: 'low',
      entries: plan.map((p) => ({
        exerciseId: p.exerciseId,
        sets: Array.from({ length: p.sets }, () => (p.timed ? { reps: 0, seconds: p.reps, loadKg: null } : { reps: p.reps, loadKg: p.loadKg })),
      })),
      notes: ['Photo saved to your workout. Automatic reading turns on once an AI vision key is configured — the values below come from your plan, so edit them to match what you actually did.'],
    };
  }
}

export const photoReader: WorkoutPhotoReader = new PlanPrefillReader();
