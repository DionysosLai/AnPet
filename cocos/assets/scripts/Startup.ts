import type { State } from './Rules';

export type Progress = (fraction: number) => Promise<void>;
export type StartupTask = (progress: Progress) => void | Promise<void>;

// 以后在这里按存档阶段提供必需的分包和远程资源任务。无任务的本地版不访问网络。
export interface StartupSources {
  subpackage?: (state: Readonly<State>) => StartupTask;
  remote?: (state: Readonly<State>) => StartupTask;
}

export function requiredTasks(state: State, sources: StartupSources): StartupTask[] {
  return [sources.subpackage?.(state), sources.remote?.(state)].filter(Boolean);
}

// 各任务占一份进度，可在任务内逐步上报。只有最后一个任务成功返回才能达到 100%。
export async function runStartup(tasks: StartupTask[], present: (percent: number) => Promise<void>) {
  let shown = -1;
  async function display(value: number) {
    if (value <= shown) return;
    shown = value;
    await present(value);
  }
  await display(0);
  for (const [i, task] of tasks.entries()) {
    await task(async fraction => {
      if (Number.isFinite(fraction) && fraction > 0 && fraction < 1)
        await display(Math.floor(((i + fraction) * 100) / tasks.length));
    });
    await display(Math.floor(((i + 1) * 100) / tasks.length));
  }
}
