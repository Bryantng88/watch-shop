type Progress = { profile: boolean; content: boolean; image: boolean; cover: boolean };
export type MediaProgressCandidate = {
  id: string;
  workTypeKey: string | null;
  workflowState: string | null;
  progress: Progress | null;
};

/** Candidates are active bindings for one Watch, newest first. A legacy publish
 * binding may omit the receipt that remains on its completed processing step. */
export function resolveMediaProgressSource(candidates: MediaProgressCandidate[], bindingId: string) {
  const index = candidates.findIndex(candidate => candidate.id === bindingId);
  const current = candidates[index];
  if (!current) return null;
  if (current.progress || current.workTypeKey !== "publish" || !["READY_TO_POST", "DONE"].includes(current.workflowState ?? "")) {
    return { bindingId: current.id, progress: current.progress };
  }
  if (candidates.slice(0, index).some(candidate => ["photography", "photoshoot", "media-processing", "publish"].includes(candidate.workTypeKey ?? ""))) {
    return { bindingId: current.id, progress: null };
  }
  for (const candidate of candidates.slice(index + 1)) {
    if (["photography", "photoshoot"].includes(candidate.workTypeKey ?? "")) break;
    if (candidate.workTypeKey !== "media-processing") continue;
    // Never skip a newer incomplete round to recover an older completion.
    if (candidate.workflowState === "DONE" && candidate.progress) {
      return { bindingId: candidate.id, progress: candidate.progress };
    }
    break;
  }
  return { bindingId: current.id, progress: null };
}
