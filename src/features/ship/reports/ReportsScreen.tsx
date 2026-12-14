import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { isNative } from "@/data/platform/capacitor";
import { reportError } from "@/data/platform/errorReporting";
import {
  saveExportFile,
  shareExportFile,
  type SavedExport,
} from "@/data/platform/files";
import { haptics } from "@/data/platform/haptics";
import { expiringEntryHref } from "@/data/ship/dashboardProvider";
import type * as ReportsNs from "@/data/ship/reports";
import type {
  ExpiringRow,
  ReportContext,
  ReportResult,
} from "@/data/ship/reports";
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  FactList,
  Figures,
  InlineNotice,
  ListGroup,
  ListItem,
  NumberField,
  PageContainer,
  PillGroup,
  Skeleton,
  StatusChip,
  toast,
} from "@/design/components";
import { formatYmdDisplay } from "@/design/dates";
import { useSuccessFlash } from "@/design/motionHooks";
import { FileSpreadsheet, FileText, Plus, Share2 } from "@/design/icons";
import { addDaysYmd } from "@/domain/ymd";

import { NoCurrentShip, RegisterLoadError } from "../register/parts";
import {
  type ShipRegisterData,
  useShipClock,
  useShipRegister,
} from "../register/useShipRegister";

type ReportsModule = typeof ReportsNs;
type Choice = "30" | "60" | "90" | "180" | "custom";
type Format = "pdf" | "csv";
type ReportKind = "expiring" | "register" | "certificates";

const CHOICES: readonly Choice[] = ["30", "60", "90", "180", "custom"];
const MAX_DAYS = 3650;

/** Reads `?days=` (deep links, screenshots): a preset or any whole number up to ten years. */
function initialDays(): { choice: Choice; custom: string } {
  const raw =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("days");
  if (raw && ["30", "60", "90", "180"].includes(raw))
    return { choice: raw as Choice, custom: "" };
  const n = Number(raw);
  if (raw && Number.isInteger(n) && n >= 1 && n <= MAX_DAYS)
    return { choice: "custom", custom: raw };
  return { choice: "30", custom: "" };
}

/**
 * Ship reports: "Expiring in the next N days" on screen and as PDF or CSV, the full LSA/FFA register and
 * the ship certificates as PDF or CSV. The generators load only when this screen opens.
 */
export default function ReportsScreen() {
  const { load, reload } = useShipRegister();
  const [reports, setReports] = useState<ReportsModule | null>(null);
  const [moduleFailed, setModuleFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    import("@/data/ship/reports")
      .then((m) => {
        if (alive) setReports(m);
      })
      .catch((err: unknown) => {
        reportError(err, { source: "ship.reports.load" });
        if (alive) setModuleFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (load.state === "error" || moduleFailed)
    return <RegisterLoadError onRetry={reload} />;
  if (load.state === "loading" || !reports) return <ReportsSkeleton />;
  if (!load.data) return <NoCurrentShip testId="reports-no-ship" />;
  return <Reports data={load.data} reports={reports} />;
}

function Reports({
  data,
  reports,
}: {
  data: ShipRegisterData;
  reports: ReportsModule;
}) {
  const { t, i18n } = useTranslation("ship-equipment");
  const navigate = useNavigate();
  const { today, rule } = useShipClock();
  const [{ choice, custom }, setDays] = useState(initialDays);
  const customDays = Number(custom.trim());
  const customValid =
    Number.isInteger(customDays) && customDays >= 1 && customDays <= MAX_DAYS;
  const days =
    choice === "custom" ? (customValid ? customDays : null) : Number(choice);

  const ctx: ReportContext = useMemo(
    () => ({
      t: (key, options) => i18n.t(key, options ?? {}),
      today,
      formatDate: (ymd) =>
        formatYmdDisplay(ymd, i18n.language).replace(/\u00a0/g, " "),
      ship: { name: data.ship.name, imo: data.ship.imo },
      maskNumbers: false,
    }),
    [i18n, today, data.ship.name, data.ship.imo]
  );
  const rows = useMemo(
    () => (days === null ? [] : reports.expiringRows(data, days, rule, ctx)),
    [reports, data, days, rule, ctx]
  );

  const make = useCallback(
    async (kind: ReportKind, format: Format): Promise<ReportResult> => {
      if (kind === "expiring")
        return format === "pdf"
          ? reports.generateExpiringPdf(rows, days ?? 30, ctx)
          : reports.generateExpiringCsv(rows, days ?? 30, ctx);
      if (kind === "register")
        return format === "pdf"
          ? reports.generateRegisterPdf(data.items, rule, ctx)
          : reports.generateRegisterCsv(data.items, rule, ctx);
      return format === "pdf"
        ? reports.generateCertificatesPdf(data.certificates, rule, ctx)
        : reports.generateCertificatesCsv(data.certificates, rule, ctx);
    },
    [reports, rows, days, ctx, data.items, data.certificates, rule]
  );

  const until = days === null ? null : addDaysYmd(today, days);

  return (
    // A dashboard: the expiring list takes the wider column, the two exports sit beside it from 840 dp.
    <PageContainer
      variant="dashboard"
      className="grid grid-cols-1 content-start items-start gap-4 pb-8 medium:gap-6 expanded:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      data-testid="ship-reports"
    >
      <Card
        as="section"
        aria-labelledby="report-expiring-title"
        className="flex flex-col gap-4 overflow-hidden"
        data-testid="report-expiring"
      >
        <CardHeader>
          <CardTitle id="report-expiring-title" as="h2">
            {days === null
              ? t("reports.expiringTitleCustom")
              : t("reports.expiringTitle", { count: days })}
          </CardTitle>
        </CardHeader>
        <div className="flex flex-col gap-3">
          <PillGroup<Choice>
            label={t("reports.daysLabel")}
            options={CHOICES.map((c) => ({
              value: c,
              label:
                c === "custom"
                  ? t("reports.custom")
                  : t("reports.daysChoice", { count: Number(c) }),
            }))}
            value={choice}
            onChange={(next) => setDays((d) => ({ ...d, choice: next }))}
            testId="report-days"
          />
          {choice === "custom" ? (
            <NumberField
              label={t("reports.customDays")}
              hint={t("reports.customDaysHint")}
              mode="numeric"
              unit={t("reports.daysUnit")}
              value={custom}
              error={
                custom.trim() !== "" && !customValid
                  ? t("reports.customDaysInvalid")
                  : undefined
              }
              onChange={(e) =>
                setDays((d) => ({ ...d, custom: e.target.value }))
              }
              containerClassName="max-w-xs"
              data-testid="report-custom-days"
            />
          ) : null}
        </div>
        {days === null || until === null ? null : (
          <>
            <p
              className="text-body text-text"
              data-testid="report-expiring-summary"
            >
              <Figures
                text={
                  rows.length === 0
                    ? t("reports.noneUntil", {
                        date: formatYmdDisplay(until, i18n.language),
                      })
                    : t("reports.countUntil", {
                        count: rows.length,
                        date: formatYmdDisplay(until, i18n.language),
                      })
                }
              />
            </p>
            <ExportActions
              kind="expiring"
              make={make}
              testId="report-expiring"
            />
            {rows.length > 0 ? (
              <ListGroup
                variant="plain"
                inset={false}
                label={t("reports.expiringList")}
                className="-mx-4 -mb-4 border-t border-divider medium:-mx-5 medium:-mb-5"
                data-testid="report-expiring-rows"
              >
                {rows.map((row) => (
                  <ExpiringRowItem
                    key={row.entry.key}
                    row={row}
                    onOpen={() => void navigate(expiringEntryHref(row.entry))}
                  />
                ))}
              </ListGroup>
            ) : null}
          </>
        )}
      </Card>

      <div className="flex flex-col gap-4 medium:gap-6">
        <ReportCard
          kind="register"
          icon={FileSpreadsheet}
          title={t("reports.registerTitle")}
          body={
            data.items.length > 0
              ? t("reports.registerBody", { count: data.items.length })
              : t("reports.registerEmpty")
          }
          empty={
            data.items.length === 0
              ? {
                  label: t("reports.addEquipment"),
                  onClick: () => void navigate("/ship/equipment/new"),
                }
              : null
          }
          make={make}
        />
        <ReportCard
          kind="certificates"
          icon={FileText}
          title={t("reports.certificatesTitle")}
          body={
            data.certificates.length > 0
              ? t("reports.certificatesBody", {
                  count: data.certificates.length,
                })
              : t("reports.certificatesEmpty")
          }
          empty={
            data.certificates.length === 0
              ? {
                  label: t("reports.addCertificates"),
                  onClick: () => void navigate("/ship/certificates/new"),
                }
              : null
          }
          make={make}
        />
      </div>
    </PageContainer>
  );
}

function ExpiringRowItem({
  row,
  onOpen,
}: {
  row: ExpiringRow;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation("ship-equipment");
  const date = formatYmdDisplay(row.date, i18n.language);
  const when =
    row.daysLeft === 0
      ? t("reports.today", { date })
      : row.daysLeft > 0
      ? t("reports.inDays", { date, count: row.daysLeft })
      : t("reports.daysAgo", { date, count: -row.daysLeft });
  return (
    <ListItem
      data-testid="report-row"
      data-source={row.entry.source}
      title={row.title}
      supporting={
        <FactList
          facts={[
            row.source,
            row.location || null,
            <Figures key="w" text={when} />,
            row.flag || null,
          ]}
        />
      }
      trailing={
        <StatusChip kind={row.entry.kind} label={row.status} size="sm" />
      }
      chevron
      onSelect={onOpen}
    />
  );
}

function ReportCard({
  kind,
  icon: Icon,
  title,
  body,
  empty,
  make,
}: {
  kind: Exclude<ReportKind, "expiring">;
  icon: typeof FileText;
  title: string;
  body: string;
  /** Nothing to export yet: the way to add the first record instead of the export buttons (C19). */
  empty: { label: string; onClick: () => void } | null;
  make: (kind: ReportKind, format: Format) => Promise<ReportResult>;
}) {
  return (
    <Card
      as="section"
      aria-labelledby={`report-${kind}-title`}
      className="flex flex-col gap-4"
      data-testid={`report-${kind}`}
    >
      <div className="flex items-start gap-3">
        <Icon
          aria-hidden
          size={24}
          strokeWidth={2}
          className="mt-0.5 shrink-0 text-text-muted"
        />
        <div className="min-w-0">
          <h2
            id={`report-${kind}-title`}
            className="text-title font-strong text-text"
          >
            {title}
          </h2>
          <p className="mt-1 text-body text-text-muted">{body}</p>
        </div>
      </div>
      {empty ? (
        <div>
          <Button
            variant="tonal"
            leadingIcon={Plus}
            onClick={empty.onClick}
            data-testid={`report-${kind}-empty`}
          >
            {empty.label}
          </Button>
        </div>
      ) : (
        <ExportActions kind={kind} make={make} testId={`report-${kind}`} />
      )}
    </Card>
  );
}

type RunState =
  | { phase: "idle" }
  | { phase: "working"; format: Format }
  | {
      phase: "done";
      format: Format;
      saved: SavedExport;
      result: ReportResult;
      n: number;
    }
  | { phase: "error"; format: Format };

/**
 * Create PDF and Create CSV: each disables while it runs (B1); on tablets the label swaps to "Creating…"
 * and then a drawn check with "Done". The result names the file and offers Share on the phone.
 */
function ExportActions({
  kind,
  make,
  testId,
}: {
  kind: ReportKind;
  make: (kind: ReportKind, format: Format) => Promise<ReportResult>;
  testId: string;
}) {
  const { t } = useTranslation("ship-equipment");
  const [run, setRun] = useState<RunState>({ phase: "idle" });
  const native = isNative();
  const pdfDone = useSuccessFlash(
    run.phase === "done" && run.format === "pdf" ? run.n : null
  );
  const csvDone = useSuccessFlash(
    run.phase === "done" && run.format === "csv" ? run.n : null
  );

  const create = async (format: Format): Promise<void> => {
    setRun({ phase: "working", format });
    try {
      const result = await make(kind, format);
      const saved = await saveExportFile(
        result.fileName,
        result.bytes,
        result.mime
      );
      void haptics.success();
      setRun((prev) => ({
        phase: "done",
        format,
        saved,
        result,
        n: (prev.phase === "done" ? prev.n : 0) + 1,
      }));
    } catch (err) {
      reportError(err, { source: `ship.reports.${kind}` });
      void haptics.error();
      setRun({ phase: "error", format });
    }
  };

  const share = async (): Promise<void> => {
    if (run.phase !== "done") return;
    try {
      await shareExportFile(
        run.saved.fileName,
        run.result.bytes,
        run.result.mime,
        { title: run.saved.fileName, dialogTitle: run.saved.fileName }
      );
    } catch (err) {
      reportError(err, { source: "ship.reports.share" });
      toast({ message: t("reports.shareFailed"), kind: "error" });
    }
  };

  const working = run.phase === "working";
  return (
    <div
      className="flex flex-col gap-3"
      data-testid={`${testId}-actions`}
      data-phase={run.phase}
    >
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          leadingIcon={FileText}
          loading={working && run.format === "pdf"}
          disabled={working}
          busyLabel={t("reports.creating")}
          successLabel={t("common:actions.done")}
          success={pdfDone}
          onClick={() => void create("pdf")}
          data-testid={`${testId}-pdf`}
        >
          {t("reports.createPdf")}
        </Button>
        <Button
          variant="secondary"
          leadingIcon={FileSpreadsheet}
          loading={working && run.format === "csv"}
          disabled={working}
          busyLabel={t("reports.creating")}
          successLabel={t("common:actions.done")}
          success={csvDone}
          onClick={() => void create("csv")}
          data-testid={`${testId}-csv`}
        >
          {t("reports.createCsv")}
        </Button>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {run.phase === "done" ? (
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
            data-testid={`${testId}-result`}
          >
            <p className="min-w-0 flex-1 basis-60 text-label text-text-muted">
              {run.saved.downloaded
                ? t("reports.downloaded")
                : t("reports.savedTo")}{" "}
              <span className="font-numeral break-all text-text">
                {run.saved.fileName}
              </span>
            </p>
            {native ? (
              <Button
                variant="ghost"
                leadingIcon={Share2}
                onClick={() => void share()}
              >
                {t("reports.share")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {run.phase === "error" ? (
          <InlineNotice kind="error" compact>
            {t("reports.failed")}
          </InlineNotice>
        ) : null}
      </div>
    </div>
  );
}

function ReportsSkeleton() {
  return (
    <PageContainer
      variant="dashboard"
      aria-hidden
      data-testid="reports-loading"
    >
      <div className="col-span-full flex flex-col gap-3">
        <Skeleton height={32} width="40%" />
        <Skeleton height={48} />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={72} />
        ))}
      </div>
    </PageContainer>
  );
}
