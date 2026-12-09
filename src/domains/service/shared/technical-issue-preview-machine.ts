type MeasurementFields = { rate?: string; amplitude?: string; beatError?: string };
/** Opening the MOVEMENT panel does not mean the user is submitting measurements. */
export function technicalIssuePreviewMachineInput(machine?: {
  enabled?: boolean;
  movementCalibre?: string;
  before?: MeasurementFields;
  after?: MeasurementFields;
}) {
  if (!machine?.enabled) return { save: false, error: null };
  const calibre = String(machine.movementCalibre ?? "").trim();
  const hasMeasurements = [machine.before, machine.after].some(phase =>
    [phase?.rate, phase?.amplitude, phase?.beatError].some(value => String(value ?? "").trim() !== ""));
  if (hasMeasurements && !calibre) return { save: false, error: "Vui lòng nhập mã máy khi cập nhật thông số máy." };
  return { save: Boolean(calibre), error: null };
}
