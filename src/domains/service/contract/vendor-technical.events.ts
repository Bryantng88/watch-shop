import { defineBusinessEventContract } from "@/domains/event/contract/business-event-contract.helpers";

export const VENDOR_TECHNICAL_EVENT_CONTRACTS = [defineBusinessEventContract({
  key: "technical_issue.vendor_report.submitted",
  label: "Vendor reported technical work complete",
  targetType: "TECHNICAL_ISSUE", group: "Service",
  knownConsumers: ["notification", "timeline"],
  payload: { name: "VendorTechnicalReportSubmitted", version: 1, required: ["reportId", "vendorId", "sourceId"] },
})];
