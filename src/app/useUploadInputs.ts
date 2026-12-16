import { useCallback, useMemo } from "react";

import { copyPaste, fetchPath } from "./transfer";
import { useTransferQueue, useUploadEnqueue } from "./transferQueue";
import { basename, uniqueName, uniquifyUploadFiles } from "./utils";
import { FileItem, TransferTask } from "./types";

function normalizeUploadDir(dir: string) {
  return dir && !dir.endsWith("/") ? `${dir}/` : dir;
}

/**
 * 目标目录里已被队列中的上传任务占用的顶层名称（文件或目录名）。
 * 上传同名文件时前端自动追加序号，不会等 PUT 时才发现冲突。
 */
export function queuedUploadNames(
  tasks: TransferTask[],
  basedir: string
): Set<string> {
  const dir = normalizeUploadDir(basedir);
  const names = new Set<string>();
  for (const task of tasks) {
    if (task.type !== "upload") continue;
    if (task.status === "canceled" || task.status === "completed") continue;
    if (normalizeUploadDir(task.basedir) !== dir) continue;
    const rest = task.remoteKey.startsWith(dir)
      ? task.remoteKey.slice(dir.length)
      : task.name;
    const top = rest.split("/").filter(Boolean)[0];
    if (top) names.add(top);
  }
  return names;
}

/** 把剪贴板的一组 key 复制/剪切到目标目录，重名自动追加序号。 */
export async function transferKeys(
  keys: string[],
  destination: string,
  mode: "copy" | "cut"
) {
  let existing: FileItem[] = [];
  try {
    existing = await fetchPath(destination);
  } catch {
    existing = [];
  }
  const taken = new Set(existing.map((file) => file.name));

  for (const key of keys) {
    const name = basename(key);
    if (mode === "cut") {
      const parent = key.slice(0, key.length - name.length);
      if (parent === destination) continue;
    }
    const targetName = uniqueName(name, taken);
    await copyPaste(key, `${destination}${targetName}`, mode === "cut");
    taken.add(targetName);
  }
}

// 上传入队的各入口：文件选择器、文件夹选择器、重名规避（含进行中任务占位）。
export function useUploadInputs(options: { cwd: string; files: FileItem[] }) {
  const { cwd, files } = options;
  const transferQueue = useTransferQueue();
  const uploadEnqueue = useUploadEnqueue();

  // 当前目录已被文件与进行中上传占用的名字
  const takenForCwd = useMemo(() => {
    const taken = new Set(files.map((item) => item.name));
    for (const name of queuedUploadNames(transferQueue, cwd)) {
      taken.add(name);
    }
    return taken;
  }, [cwd, files, transferQueue]);

  const enqueueToDir = useCallback(
    (incoming: File[], basedir: string, taken: Iterable<string>) => {
      if (!incoming.length) return;
      // 拖拽到文件夹上传走的是另一条路径：除了目标目录已有名称，还必须避让
      // 队列中正在上传/等待重试的同名任务，否则会互相覆盖或产生重复条目。
      const used = new Set(taken);
      for (const name of queuedUploadNames(transferQueue, basedir)) {
        used.add(name);
      }
      const unique = uniquifyUploadFiles(incoming, used);
      uploadEnqueue(...unique.map((file) => ({ file, basedir })));
    },
    [transferQueue, uploadEnqueue]
  );

  return { transferQueue, uploadEnqueue, takenForCwd, enqueueToDir };
}
