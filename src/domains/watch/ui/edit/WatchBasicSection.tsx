"use client";

import { WATCH_CASE_SHAPE_OPTIONS as CASE_SHAPE_OPTIONS } from "../../shared/watch-case-shape.options";
import { AdminRequiredMark } from "@/domains/shared/ui/admin-design-contract/AdminRequiredMark";
import { WATCH_MOVEMENT_TYPE_VALUES, type WatchProfileField, type WatchProfileIssues } from "../../shared/watch-profile-requirements";
import { WATCH_STYLE_OPTIONS } from "../../shared/watch-style.options";
import { useEffect, useId, useState } from "react";
import { Pencil, Sparkles } from "lucide-react";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";
import { buildWatchTitleFromForm } from "../../shared/watch-title-sku.helpers";
import type { WatchFormValues } from "../../client/form/watch-form.types";
import {
  Button,
  cx,
  FieldLabel,
  Input,
  moneyPreview,
  SectionCard,
  Select,
  Textarea,
  Toggle,
} from "./shared";
import WatchBrandField from "./WatchBrandField";
import { PostTargetMultiSelect } from "@/domains/shared/ui/post-target/PostTargetMultiSelect";
import {
  installStrapFromSpecAction,
  listAvailableClaspsAction,
  listAvailableStrapsAction,
} from "@/domains/strap/client/strap.actions";
import type { StrapListProjectionRow } from "@/domains/projection/server/strap-list";
import { suggestWatchSpecWithOpenAIAction } from "../../client/form/watch-ai-spec.actions";
import { complications } from "@/constants/constants";

export type SimpleOption = {
  id: string;
  name: string;
  slug?: string | null;
  platform?: string | null;
};

type Props = {
  watchId: string;
  values: WatchFormValues["basic"];
  spec: WatchFormValues["spec"];
  pricing: WatchFormValues["pricing"];
  media: WatchFormValues["media"];
  categories: SimpleOption[];
  postTargets: SimpleOption[];
  onChange: (patch: Partial<WatchFormValues["basic"]>) => void;
  onSpecChange: (patch: Partial<WatchFormValues["spec"]>) => void;
  onPricingChange: (patch: Partial<WatchFormValues["pricing"]>) => void;
  brands: SimpleOption[];
  onBrandsChange: (brands: SimpleOption[]) => void;
  canViewCost: boolean;
  canEditPrice: boolean;
  defaultOpen?: boolean;
  actions?: React.ReactNode;
  priceVisibilityControl?: React.ReactNode;
  collapsible?: boolean;
  surface?: "card" | "flat";
  profileIssues?: WatchProfileIssues;
};

const MOVEMENT_TYPE_OPTIONS = WATCH_MOVEMENT_TYPE_VALUES.map((value) => ({ value, label: value }));

const MATERIAL_OPTIONS = [
  "STAINLESS_STEEL",
  "TITANIUM",
  "TUNGSTEN",
  "CERAMIC",
  "CARBON",
  "GOLD",
  "PLATINUM",
  "SILVER",
  "BRASS",
  "OTHER",
].map((value) => ({ value, label: value }));

const CRYSTAL_OPTIONS = [
  { value: "SAPPHIRE", label: "Sapphire (Kính sapphire)" },
  { value: "ACRYLIC", label: "Acrylic (Kính acrylic)" },
  { value: "MINERAL", label: "Mineral (Kính khoáng)" },
  { value: "HARDLEX", label: "Hardlex" },
  { value: "AR_COATED", label: "AR-coated (Phủ chống phản xạ)" },
];

const MATERIAL_PROFILE_OPTIONS = [
  { value: "SINGLE_MATERIAL", label: "Single material" },
  { value: "BIMETAL", label: "Bi-metal / Two tone" },
  { value: "COATED", label: "Coated / Plated" },
  { value: "OTHER", label: "Other" },
];

const GOLD_TREATMENT_OPTIONS = [
  "SOLID_GOLD",
  "CAPPED_GOLD",
  "GOLD_PLATED",
  "GOLD_VERMEIL",
  "GOLD_FILLED",
].map((value) => ({ value, label: value }));

const GOLD_COLOR_OPTIONS = [
  { value: "YELLOW", label: "Yellow gold" },
  { value: "ROSE", label: "Pink / Rose gold" },
  { value: "WHITE", label: "White gold" },
  { value: "MIXED", label: "Mixed gold" },
];

const GOLD_KARAT_OPTIONS = ["10", "14", "18"].map((value) => ({
  value,
  label: `${value}K`,
}));

const BRACELET_OPTIONS = [
  "LEATHER",
  "BRACELET",
  "RUBBER",
  "NATO",
  "CANVASS",
  "SPECIAL",
].map((value) => ({ value, label: value }));

const STRAP_SET_TYPE_OPTIONS = [
  { value: "BRAND_ORIGINAL", label: "Dây / khóa chính hãng" },
  { value: "COMPONENT", label: "Dây / khóa linh kiện" },
];

const STRAP_COMPONENT_SOURCE_OPTIONS = [
  { value: "KEEP_CURRENT", label: "Dây đi kèm đồng hồ" },
  { value: "FROM_STOCK", label: "Lấy dây thay từ kho" },
];

function buildTitlePreviewValues(
  values: WatchFormValues["basic"],
  spec: WatchFormValues["spec"],
): WatchFormValues {
  return {
    watchId: "",
    productId: "",
    header: { sku: "", status: "", serviceState: "" },
    basic: values,
    spec,
    content: {
      titleOverride: "",
      hookText: "",
      body: "",
      bulletSpecs: [],
      hashTags: "",
    },
    pricing: {
      salePrice: "",
      listPrice: "",
      minPrice: "",
      costPrice: "",
      serviceCost: "",
      landedCost: "",
      pricingNote: "",
    },
    media: {
      inlineImage: null,
      coverImage: null,
      poolImages: [],
      galleryImages: [],
      imageCount: 0,
      hasBox: false,
      hasPapers: false,
      bookletIncluded: false,
      cardIncluded: false,
    },
  };
}

function compactParts(parts: Array<string | null | undefined>) {
  return parts.map((part) => String(part ?? "").trim()).filter(Boolean);
}

function onlyMoney(value: string) {
  return value.replace(/[^\d]/g, "");
}

function getBrandName(brandId: string, brands: SimpleOption[]) {
  return brands.find((brand) => brand.id === brandId)?.name ?? "";
}

function normalizeBrandName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .toLowerCase();
}

function FormSection({
  index,
  title,
  subtitle,
  children,
}: {
  index: number;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-slate-200 pt-6 first:border-t-0 first:pt-0">
      <div className="-mx-2 mb-5 flex items-start gap-3 rounded-lg bg-slate-50 px-2 py-2 ring-1 ring-inset ring-slate-100">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
          {index}
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-3">
        {children}
      </div>
    </section>
  );
}

function SummaryChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex min-h-6 items-center rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-700">
      {children}
    </span>
  );
}

export default function WatchBasicSection({
  watchId,
  values,
  spec,
  pricing,
  media,
  brands,
  categories,
  postTargets,
  onChange,
  onSpecChange,
  onPricingChange,
  onBrandsChange,
  canViewCost,
  canEditPrice,
  defaultOpen = false,
  actions,
  priceVisibilityControl,
  collapsible = true,
  surface = "card",
  profileIssues = {},
}: Props) {
  void categories;
  const profileId = useId();
  const requiredProps = (field: WatchProfileField) => ({
    id: `${profileId}-${field}`,
    "aria-required": true as const,
    "aria-invalid": Boolean(profileIssues[field]) || undefined,
    "aria-describedby": profileIssues[field] ? `${profileId}-${field}-error` : undefined,
  });
  const fieldError = (field: WatchProfileField) => profileIssues[field]
    ? <p id={`${profileId}-${field}-error`} className="mt-1 text-xs text-rose-700">{profileIssues[field]}</p> : null;

  const materialProfile = spec.materialProfile || "SINGLE_MATERIAL";
  const isBimetal = materialProfile === "BIMETAL";
  const isCoated = materialProfile === "COATED";
  const isSolidGold = spec.primaryCaseMaterial === "GOLD";
  const hasGoldMaterial = isSolidGold || spec.secondaryCaseMaterial === "GOLD" || isCoated;
  const generatedTitle = buildWatchTitleFromForm(
    buildTitlePreviewValues(values, spec),
    brands,
  );
  const brandName = getBrandName(values.brandId, brands);
  const summaryTitle = values.title || generatedTitle || "Untitled watch";
  const summaryParts = compactParts([
    values.yearText,
    brandName,
    spec.model,
    spec.referenceNumber,
    spec.nickname,
    values.movementType,
  ]);
  const specParts = compactParts([
    spec.dialColor ? `${spec.dialColor} dial` : "",
    spec.caseShape,
    spec.caseSizeMM ? `${spec.caseSizeMM}mm` : "",
    spec.primaryCaseMaterial,
    spec.braceletType,
  ]);
  const [availableStraps, setAvailableStraps] = useState<
    StrapListProjectionRow[]
  >([]);
  const [selectedStrapId, setSelectedStrapId] = useState("");
  const [availableClasps, setAvailableClasps] = useState<
    Awaited<ReturnType<typeof listAvailableClaspsAction>>
  >([]);
  const [selectedClaspId, setSelectedClaspId] = useState("");
  const [loadingStraps, setLoadingStraps] = useState(false);
  const [installingStrap, setInstallingStrap] = useState(false);
  const [strapMessage, setStrapMessage] = useState("");
  const [aiPending, setAiPending] = useState(false);
  const [aiMessage, setAiMessage] = useState("");
  const [suggestedBrandName, setSuggestedBrandName] = useState("");
  const [aiSources, setAiSources] = useState<Array<{ title: string; url: string }>>([]);

  async function fillMissingSpecsWithAI() {
    setAiPending(true);
    setAiMessage("");
    setSuggestedBrandName("");
    setAiSources([]);
    try {
      const imageKeys = [
        media.inlineImage?.key,
        ...media.poolImages.map((item) => item.key),
        ...media.galleryImages.map((item) => item.key),
      ].filter((key): key is string => Boolean(key));
      const suggestion = await suggestWatchSpecWithOpenAIAction({
        current: { basic: values, spec },
        brandName,
        availableBrandNames: brands.map((brand) => brand.name),
        imageKeys,
      });
      const basicPatch: Partial<WatchFormValues["basic"]> = {};
      const specPatch: Partial<WatchFormValues["spec"]> = {};
      let filled = 0;
      if (!values.brandId && suggestion.brandName) {
        const suggestedBrand = normalizeBrandName(suggestion.brandName);
        const matchedBrand = brands.find(
          (brand) => normalizeBrandName(brand.name) === suggestedBrand,
        );
        if (matchedBrand) {
          basicPatch.brandId = matchedBrand.id;
          basicPatch.brandName = matchedBrand.name;
          specPatch.specBrand = matchedBrand.name;
          setSuggestedBrandName("");
          filled += 1;
        } else {
          setSuggestedBrandName(suggestion.brandName.trim());
        }
      }
      const fillBasic = (key: "yearText" | "movementType" | "style") => {
        const next = suggestion[key];
        if (!values[key] && next) { basicPatch[key] = next; filled += 1; }
      };
      const specKeys = [
        "model", "referenceNumber", "nickname", "caseShape", "caseSizeMM",
        "lugToLugMM", "thicknessMM", "crystal", "dialColor", "calibre",
        "materialProfile", "primaryCaseMaterial", "secondaryCaseMaterial",
        "goldTreatment", "goldKarat", "braceletType", "strapMaterialText",
        "waterResistance", "powerReserve", "dialFinish", "buckleType", "materialNote",
      ] as const;
      fillBasic("yearText");
      fillBasic("movementType");
      fillBasic("style");
      for (const key of specKeys) {
        const next = suggestion[key];
        if (!spec[key] && next) { specPatch[key] = next; filled += 1; }
      }
      if (!spec.goldColors.length && suggestion.goldColors.length) {
        specPatch.goldColors = suggestion.goldColors;
        filled += 1;
      }
      if (!spec.complicationNames.length && suggestion.complicationNames.length) {
        specPatch.complicationNames = suggestion.complicationNames;
        filled += 1;
      }
      if (Object.keys(basicPatch).length) onChange(basicPatch);
      if (Object.keys(specPatch).length) onSpecChange(specPatch);
      setAiSources(suggestion.researchSources);
      const reviewNote = suggestion.confidenceNotes.length
        ? ` Cần kiểm tra: ${suggestion.confidenceNotes.join("; ")}`
        : "";
      setAiMessage(`AI đã điền ${filled} trường còn trống. Hãy review trước khi xác nhận.${reviewNote}`);
    } catch (error) {
      setAiMessage(error instanceof Error ? error.message : "Không thể tạo bản nháp thông số bằng AI.");
    } finally {
      setAiPending(false);
    }
  }

  useEffect(() => {
    if (spec.strapComponentSource !== "FROM_STOCK") return;
    let active = true;
    setLoadingStraps(true);
    setStrapMessage("");
    void Promise.all([listAvailableStrapsAction(), listAvailableClaspsAction()])
      .then(([straps, clasps]) => {
        if (active) {
          setAvailableStraps(straps);
          setAvailableClasps(clasps);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setStrapMessage(
            error instanceof Error
              ? error.message
              : "Không tải được tồn kho dây.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingStraps(false);
      });
    return () => {
      active = false;
    };
  }, [spec.strapComponentSource]);

  async function installSelectedStrap() {
    if (!selectedStrapId) return;
    setInstallingStrap(true);
    setStrapMessage("");
    try {
      await installStrapFromSpecAction({
        watchId,
        variantId: selectedStrapId,
        claspVariantId: selectedClaspId || null,
      });
      const installed = availableStraps.find(
        (item) => item.variantId === selectedStrapId,
      );
      setStrapMessage(`Đã gắn ${installed?.title ?? "dây"} vào Watch.`);
      setAvailableStraps((rows) =>
        rows.filter((item) => item.variantId !== selectedStrapId),
      );
      setSelectedStrapId("");
      if (selectedClaspId) {
        setAvailableClasps((rows) =>
          rows.filter((item) => item.variantId !== selectedClaspId),
        );
        setSelectedClaspId("");
      }
    } catch (error) {
      setStrapMessage(
        error instanceof Error ? error.message : "Không thể gắn dây vào Watch.",
      );
    } finally {
      setInstallingStrap(false);
    }
  }

  return (
    <SectionCard
      defaultOpen={defaultOpen}
      icon={<Pencil className="h-5 w-5" />}
      title="Thông tin chính"
      subtitle="Thông tin định danh, thông số và dữ liệu tạo nội dung."
      actions={actions}
      collapsible={collapsible}
      surface={surface}
    >
      <div className="space-y-6">
        <p className="text-xs text-slate-600"><AdminRequiredMark /> Bắt buộc để hoàn tất mục Thông tin. Vẫn có thể Lưu tạm khi chưa nhập đủ.</p>
        <div className={cx(ADMIN_UI.insightSurface, "rounded-xl p-4 sm:p-5", surface === "flat" ? "hidden sm:block" : "sticky top-0 z-10")}>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-blue-600">
                Realtime summary
              </div>
              <div className="mt-1 break-words text-base font-semibold text-slate-950">
                {summaryTitle}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {summaryParts.length ? (
                  summaryParts.map((part) => (
                    <SummaryChip key={part}>{part}</SummaryChip>
                  ))
                ) : (
                  <span className="text-sm text-slate-400">
                    Chưa đủ thông tin định danh
                  </span>
                )}
              </div>
              {specParts.length ? (
                <div className="mt-2 text-xs text-slate-600">
                  {specParts.join(" - ")}
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                variant="quiet"
                onClick={fillMissingSpecsWithAI}
                disabled={aiPending}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {aiPending ? "AI đang đọc ảnh..." : "AI điền thông số"}
              </Button>
              <Button
                type="button"
                variant="quiet"
                onClick={() => onChange({ title: generatedTitle })}
              >
                Áp dụng tên
              </Button>
            </div>
          </div>
          {aiMessage ? (
            <div className="mt-3 border-t border-blue-100 pt-3 text-sm text-slate-700">
              <div>{aiMessage}</div>
              {aiSources.length ? (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span className="font-semibold">Nguồn đối chiếu:</span>
                  {aiSources.map((source) => (
                    <a
                      key={source.url}
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="max-w-64 truncate underline underline-offset-2"
                    >
                      {source.title}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <FormSection
          index={1}
          title="Nhận diện"
          subtitle="Thông tin nhận diện của chiếc đồng hồ."
        >
          <div data-watch-profile-field="brandId">
            <WatchBrandField
              required
              controlId={`${profileId}-brandId`}
              error={profileIssues.brandId}
              value={values.brandId}
              brands={brands}
              suggestedName={suggestedBrandName}
              onBrandsChange={onBrandsChange}
              onChange={(brandId) => {
                setSuggestedBrandName("");
                const nextBrandName = brands.find((brand) => brand.id === brandId)?.name ?? "";
                onChange({ brandId, brandName: nextBrandName });
                onSpecChange({ specBrand: nextBrandName });
              }}
              onSuggestionHandled={() => setSuggestedBrandName("")}
            />
          </div>

          <div data-watch-profile-field="model">
            <FieldLabel required htmlFor={`${profileId}-model`}>Model</FieldLabel>
            <Input
              {...requiredProps("model")}
              value={spec.model}
              onChange={(event) => onSpecChange({ model: event.target.value })}
              placeholder="Seamaster / Datejust / Tank..."
            />
            {fieldError("model")}
          </div>

          <div>
            <FieldLabel>Reference</FieldLabel>
            <Input
              value={spec.referenceNumber}
              onChange={(event) =>
                onSpecChange({ referenceNumber: event.target.value })
              }
              placeholder="Reference"
            />
          </div>

          <div>
            <FieldLabel>Tên gọi</FieldLabel>
            <Input
              value={spec.nickname}
              onChange={(event) =>
                onSpecChange({ nickname: event.target.value })
              }
              placeholder="Jumbo / Ghost / Linen dial..."
            />
          </div>

          <div data-watch-profile-field="yearText">
            <FieldLabel required htmlFor={`${profileId}-yearText`}>Năm sản xuất</FieldLabel>
            <Input
              {...requiredProps("yearText")}
              value={values.yearText}
              onChange={(event) => onChange({ yearText: event.target.value })}
              placeholder="1970s / 1990s / ..."
            />
            {fieldError("yearText")}
          </div>

          <div>
            <FieldLabel>Màu mặt số</FieldLabel>
            <Input
              value={spec.dialColor}
              onChange={(event) =>
                onSpecChange({ dialColor: event.target.value })
              }
              placeholder="Silver / Black / Champagne"
            />
          </div>

          <div>
            <FieldLabel>Hoàn thiện mặt số</FieldLabel>
            <Input
              value={spec.dialFinish}
              onChange={(event) =>
                onSpecChange({ dialFinish: event.target.value })
              }
              placeholder="Sunburst / linen / brushed / ..."
            />
          </div>

          <div data-watch-profile-field="style">
            <FieldLabel required htmlFor={`${profileId}-style`}>Phong cách</FieldLabel>
            <Select
              {...requiredProps("style")}
              value={values.style}
              onChange={(event) => onChange({ style: event.target.value })}
              options={WATCH_STYLE_OPTIONS}
              placeholder="Chọn phong cách"
            />
            {fieldError("style")}
          </div>

          <div className="flex items-end pb-1">
            <Toggle
              checked={values.isCollectible}
              label="Collectible"
              onChange={(isCollectible) => onChange({ isCollectible })}
            />
          </div>

          <div className="md:col-span-3">
            <FieldLabel>Complication</FieldLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              {Array.from(new Set([...complications, ...spec.complicationNames])).map((name) => {
                const checked = spec.complicationNames.includes(name);
                return (
                  <Toggle key={name} checked={checked} label={name} onChange={(next) =>
                    onSpecChange({ complicationNames: next
                      ? [...spec.complicationNames, name]
                      : spec.complicationNames.filter((item) => item !== name) })
                  } />
                );
              })}
            </div>
          </div>
        </FormSection>

        <FormSection
          index={2}
          title="Bộ máy & vỏ"
          subtitle="Thông tin về bộ máy và vỏ đồng hồ."
        >
          <div data-watch-profile-field="movementType">
            <FieldLabel required htmlFor={`${profileId}-movementType`}>Loại máy</FieldLabel>
            <Select
              {...requiredProps("movementType")}
              value={values.movementType}
              onChange={(event) =>
                onChange({ movementType: event.target.value })
              }
              options={MOVEMENT_TYPE_OPTIONS}
              placeholder="Chọn loại máy"
            />
            {fieldError("movementType")}
          </div>

          <div>
            <FieldLabel>Calibre bộ máy</FieldLabel>
            <Input
              value={values.movementCalibre}
              onChange={(event) =>
                onChange({ movementCalibre: event.target.value })
              }
              placeholder="L993.1 / 7S26 / ..."
            />
          </div>

          <div data-watch-profile-field="caseSizeMM">
            <FieldLabel required htmlFor={`${profileId}-caseSizeMM`}>Đường kính vỏ (mm)</FieldLabel>
            <Input
              {...requiredProps("caseSizeMM")}
              value={spec.caseSizeMM}
              onChange={(event) =>
                onSpecChange({ caseSizeMM: event.target.value })
              }
              placeholder="35"
            />
            {fieldError("caseSizeMM")}
          </div>

          <div>
            <FieldLabel>Lug-to-lug (mm)</FieldLabel>
            <Input
              value={spec.lugToLugMM}
              onChange={(event) =>
                onSpecChange({ lugToLugMM: event.target.value })
              }
              placeholder="44"
            />
          </div>

          <div>
            <FieldLabel>Độ dày (mm)</FieldLabel>
            <Input
              value={spec.thicknessMM}
              onChange={(event) =>
                onSpecChange({ thicknessMM: event.target.value })
              }
              placeholder="11"
            />
          </div>

          <div data-watch-profile-field="caseShape">
            <FieldLabel required htmlFor={`${profileId}-caseShape`}>Dáng vỏ</FieldLabel>
            <Select
              {...requiredProps("caseShape")}
              value={spec.caseShape}
              onChange={(event) =>
                onSpecChange({ caseShape: event.target.value })
              }
              options={CASE_SHAPE_OPTIONS}
              placeholder="Chọn dáng vỏ"
            />
            {fieldError("caseShape")}
          </div>

          <div>
            <FieldLabel>Kính</FieldLabel>
            <Select
              value={spec.crystal}
              onChange={(event) =>
                onSpecChange({ crystal: event.target.value })
              }
              options={CRYSTAL_OPTIONS}
              placeholder="Chọn loại kính"
            />
          </div>
        </FormSection>

        <FormSection
          index={3}
          title="Dây & khóa"
          subtitle="Chọn bộ đi kèm đồng hồ hoặc xuất dây và khóa trực tiếp từ kho."
        >
          <div>
            <FieldLabel>Nguồn dây & khóa</FieldLabel>
            <Select
              value={spec.strapComponentSource}
              onChange={(event) => {
                const source = event.target.value;
                onSpecChange({
                  strapComponentSource: source,
                  ...(source === "FROM_STOCK"
                    ? {
                        strapSetType: "",
                        braceletType: "",
                        buckleType: "",
                      }
                    : {}),
                });
              }}
              options={STRAP_COMPONENT_SOURCE_OPTIONS}
              placeholder="Chọn đi kèm đồng hồ / từ kho"
            />
          </div>

          {spec.strapComponentSource === "KEEP_CURRENT" ? (
            <>
              <div>
                <FieldLabel>Loại dây đi kèm</FieldLabel>
                <Select
                  value={spec.braceletType}
                  onChange={(event) =>
                    onSpecChange({ braceletType: event.target.value })
                  }
                  options={BRACELET_OPTIONS}
                  placeholder="Chọn loại dây"
                />
              </div>

              <div>
                <FieldLabel>Loại khóa đi kèm</FieldLabel>
                <Input
                  value={spec.buckleType}
                  onChange={(event) =>
                    onSpecChange({ buckleType: event.target.value })
                  }
                  placeholder="Pin buckle / deployant / ..."
                />
              </div>

              <div>
                <FieldLabel>Nguồn gốc bộ dây / khóa</FieldLabel>
                <Select
                  value={spec.strapSetType}
                  onChange={(event) =>
                    onSpecChange({ strapSetType: event.target.value })
                  }
                  options={STRAP_SET_TYPE_OPTIONS}
                  placeholder="Chọn chính hãng / linh kiện"
                />
              </div>
            </>
          ) : null}

          {spec.strapComponentSource === "FROM_STOCK" ? (
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 md:col-span-3">
              <div className="mb-3">
                <div className="text-sm font-semibold text-slate-900">
                  Xuất dây & khóa từ kho
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Thuộc tính chính hãng/linh kiện và loại khóa được lấy từ sản
                  phẩm kho, không cần khai báo lại.
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <Select
                  value={selectedStrapId}
                  onChange={(event) => setSelectedStrapId(event.target.value)}
                  options={availableStraps.map((item) => ({
                    value: item.variantId,
                    label: `${item.title} · ${item.lugWidthMM}-${item.buckleWidthMM ?? "—"} · tồn ${item.stockQty}`,
                  }))}
                  placeholder={
                    loadingStraps
                      ? "Đang tải inventory..."
                      : availableStraps.length
                        ? "Chọn dây phù hợp"
                        : "Không có dây còn tồn"
                  }
                />
                <Select
                  value={selectedClaspId}
                  onChange={(event) => setSelectedClaspId(event.target.value)}
                  options={availableClasps.map((item) => ({
                    value: item.variantId,
                    label: `${item.title} · ${item.claspType} · ${item.widthMM} mm · tồn ${item.stockQty}`,
                  }))}
                  placeholder={
                    loadingStraps
                      ? "Đang tải inventory khóa..."
                      : availableClasps.length
                        ? "Chọn khóa từ kho (không bắt buộc)"
                        : "Không có khóa còn tồn"
                  }
                />
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  variant="outline"
                  type="button"
                  onClick={installSelectedStrap}
                  disabled={!selectedStrapId || installingStrap}
                  className="shrink-0"
                >
                  {installingStrap ? "Đang xuất kho..." : "Gắn vào Watch"}
                </Button>
              </div>
              {strapMessage ? (
                <div className="mt-2 text-xs font-medium text-violet-700">
                  {strapMessage}
                </div>
              ) : null}
            </div>
          ) : null}
        </FormSection>

        <FormSection
          index={4}
          title="Chất liệu"
          subtitle="Chất liệu và kiểu hoàn thiện."
        >
          <div>
            <FieldLabel>Chất liệu chính</FieldLabel>
            <Select
              value={spec.primaryCaseMaterial}
              onChange={(event) => {
                const primaryCaseMaterial = event.target.value;
                onSpecChange({
                  primaryCaseMaterial,
                  ...(primaryCaseMaterial === "GOLD" ? { goldTreatment: "SOLID_GOLD" } : {}),
                });
              }}
              options={MATERIAL_OPTIONS}
              placeholder="Chọn chất liệu"
            />
          </div>

          <div>
            <FieldLabel>Cấu trúc chất liệu</FieldLabel>
            <Select
              value={spec.materialProfile}
              onChange={(event) => {
                const next = event.target.value;

                onSpecChange({
                  materialProfile: next,
                  ...(next === "SINGLE_MATERIAL" && spec.primaryCaseMaterial !== "GOLD"
                    ? {
                        secondaryCaseMaterial: "",
                        goldTreatment: "",
                        goldColors: [],
                        goldKarat: "",
                        goldWeightGrams: "",
                      }
                    : {}),
                  ...(next === "BIMETAL"
                    ? {
                        goldTreatment: "",
                      }
                    : {}),
                  ...(next === "COATED"
                    ? {
                        secondaryCaseMaterial: "",
                      }
                    : {}),
                });
              }}
              options={MATERIAL_PROFILE_OPTIONS}
            />
          </div>

          <div className={cx(!isBimetal && !isCoated ? "hidden md:block" : "")}>
            {isBimetal ? (
              <>
                <FieldLabel>Chất liệu phụ</FieldLabel>
                <Select
                  value={spec.secondaryCaseMaterial}
                  onChange={(event) =>
                    onSpecChange({
                      secondaryCaseMaterial: event.target.value,
                      ...(event.target.value === "GOLD" ? { goldTreatment: "SOLID_GOLD" } : {}),
                    })
                  }
                  options={MATERIAL_OPTIONS}
                  placeholder="Chọn chất liệu phụ"
                />
              </>
            ) : isCoated ? (
              <>
                <FieldLabel>Kiểu xử lý vàng</FieldLabel>
                <Select
                  value={spec.goldTreatment}
                  onChange={(event) =>
                    onSpecChange({ goldTreatment: event.target.value })
                  }
                  options={GOLD_TREATMENT_OPTIONS}
                  placeholder="Chọn kiểu xử lý vàng"
                />
              </>
            ) : null}
          </div>

          {hasGoldMaterial ? (
            <>
              {isSolidGold ? (
                <div className="md:col-span-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
                  Solid gold · khai báo màu, tuổi vàng và khối lượng phần vàng để phục vụ định giá.
                </div>
              ) : null}
              <div>
                <FieldLabel>Tuổi vàng</FieldLabel>
                <Select
                  value={spec.goldKarat}
                  onChange={(event) =>
                    onSpecChange({ goldKarat: event.target.value })
                  }
                  options={GOLD_KARAT_OPTIONS}
                  placeholder="Chọn tuổi vàng"
                />
              </div>

              <div className="md:col-span-2">
                <FieldLabel>Màu vàng</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {GOLD_COLOR_OPTIONS.map((color) => {
                    const checked = spec.goldColors.includes(color.value);

                    return (
                      <Toggle
                        key={color.value}
                        checked={checked}
                        label={color.label}
                        onChange={(next) => {
                          const current = spec.goldColors || [];
                          onSpecChange({
                            goldColors: next
                              ? [...current, color.value]
                              : current.filter((item) => item !== color.value),
                          });
                        }}
                      />
                    );
                  })}
                </div>
              </div>
              {isSolidGold ? <div>
                <FieldLabel>Trọng lượng vàng (g)</FieldLabel>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  inputMode="decimal"
                  value={spec.goldWeightGrams}
                  onChange={(event) => onSpecChange({ goldWeightGrams: event.target.value })}
                  placeholder="Khối lượng riêng phần vàng"
                />
                <p className="mt-1 text-[11px] text-slate-500">Không phải tổng trọng lượng đồng hồ.</p>
              </div> : null}
            </>
          ) : null}
        </FormSection>

        <FormSection
          index={5}
          title="Giá"
          subtitle="Thông tin giá cần biết khi hoàn thiện thông số."
        >
          <div>
            <FieldLabel>Giá mua</FieldLabel>
            <div className="flex h-[40px] items-center border-b border-slate-200 text-sm font-medium text-slate-900">
              {canViewCost ? moneyPreview(pricing.costPrice) : "-"}
            </div>
          </div>

          <div>
            <FieldLabel>Giá bán</FieldLabel>
            <Input
              inputMode="numeric"
              value={pricing.salePrice}
              onChange={(event) =>
                onPricingChange({ salePrice: onlyMoney(event.target.value) })
              }
              placeholder="VD: 18500000"
              disabled={!canEditPrice}
            />
            {priceVisibilityControl}
          </div>
        </FormSection>

        <FormSection
          index={6}
          title="Bổ sung"
          subtitle="Các thông tin bổ sung khác."
        >
          <div data-watch-profile-field="postTargetIds">
            <FieldLabel required htmlFor={`${profileId}-postTargetIds`}>Trang đăng / xuất bản</FieldLabel>
            <PostTargetMultiSelect
              selectProps={requiredProps("postTargetIds")}
              value={values.postTargetIds}
              options={postTargets}
              onChange={(postTargetIds) => onChange({ postTargetIds })}
            />
            {fieldError("postTargetIds")}
          </div>

          <div>
            <FieldLabel>Tên hiển thị tùy chỉnh</FieldLabel>
            <Input
              value={values.title}
              onChange={(event) => onChange({ title: event.target.value })}
              placeholder={generatedTitle || "Tên đồng hồ"}
            />
          </div>

          <div>
            <FieldLabel>Ghi chú chất liệu</FieldLabel>
            <Textarea
              rows={2}
              value={spec.materialNote}
              onChange={(event) =>
                onSpecChange({ materialNote: event.target.value })
              }
              placeholder="Ghi chú chất liệu"
              className="min-h-[40px]"
            />
          </div>
        </FormSection>
      </div>
    </SectionCard>
  );
}
