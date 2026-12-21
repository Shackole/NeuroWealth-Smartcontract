export class BackgroundWork {
  private accepting = true;
  private readonly inFlight = new Map<Promise<unknown>, string>();

  get isAccepting(): boolean {
    return this.accepting;
  }

  get activeCount(): number {
    return this.inFlight.size;
  }

  run<T>(type: string, work: () => Promise<T>): Promise<T> | null {
    if (!this.accepting) return null;

    const task = Promise.resolve().then(work);
    this.inFlight.set(task, type);
    void task.then(
      () => this.inFlight.delete(task),
      () => this.inFlight.delete(task),
    );
    return task;
  }

  stopAccepting(): void {
    this.accepting = false;
  }

  async drain(timeoutMs: number): Promise<BackgroundWorkShutdownSummary> {
    this.stopAccepting();

    let timeout: ReturnType<typeof setTimeout> | undefined;
    const drained = (async (): Promise<BackgroundWorkShutdownSummary> => {
      while (this.inFlight.size > 0) {
        await Promise.allSettled([...this.inFlight.keys()]);
      }
      return { drained: true, unfinishedCount: 0, unfinishedByType: {} };
    })();
    const deadline = new Promise<BackgroundWorkShutdownSummary>((resolve) => {
      timeout = setTimeout(() => {
        const unfinishedByType: Record<string, number> = {};
        for (const type of this.inFlight.values()) {
          unfinishedByType[type] = (unfinishedByType[type] ?? 0) + 1;
        }
        resolve({
          drained: false,
          unfinishedCount: this.inFlight.size,
          unfinishedByType,
        });
      }, Math.max(0, timeoutMs));
    });

    try {
      return await Promise.race([drained, deadline]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
}

export interface BackgroundWorkShutdownSummary {
  drained: boolean;
  unfinishedCount: number;
  unfinishedByType: Record<string, number>;
}
