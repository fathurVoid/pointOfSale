import { useCallback, useEffect, useRef, useState } from "react";
import AccessibleDialog from "../components/AccessibleDialog";
import api from "../lib/api";
import { formatCashierTimestamp } from "../lib/dateTime";

const PASSWORD_MIN_LENGTH = 12;
const EMAIL_MAX_LENGTH = 255;
const INACTIVE_ACCOUNT_BACKEND_MESSAGE = "Your account has been deactivated.";
const INACTIVE_ACCOUNT_MESSAGE =
  "Akun Anda telah dinonaktifkan. Silakan hubungi Owner.";
const SESSION_EXPIRED_MESSAGE =
  "Sesi Anda telah berakhir. Silakan login kembali.";

const INITIAL_CREATE_FORM = {
  name: "",
  email: "",
  password: "",
  password_confirmation: "",
};

const INITIAL_RESET_FORM = {
  password: "",
  password_confirmation: "",
};

function extractFieldErrors(errors) {
  const result = {};

  if (!errors || typeof errors !== "object") {
    return result;
  }

  for (const [field, messages] of Object.entries(errors)) {
    if (Array.isArray(messages) && messages.length > 0) {
      result[field] = String(messages[0]);
    }
  }

  return result;
}

function isInactiveAccountError(error) {
  const message = error?.response?.data?.message;

  return (
    error?.response?.status === 403 &&
    typeof message === "string" &&
    message.trim() === INACTIVE_ACCOUNT_BACKEND_MESSAGE
  );
}

function resolveApiError(error) {
  const status = error?.response?.status;
  const data = error?.response?.data;

  if (status === 401) {
    return {
      message: SESSION_EXPIRED_MESSAGE,
      fieldErrors: {},
    };
  }

  if (isInactiveAccountError(error)) {
    return {
      message: INACTIVE_ACCOUNT_MESSAGE,
      fieldErrors: {},
    };
  }

  if (status === 403) {
    return {
      message: "Akses ditolak. Hanya Owner aktif yang dapat mengelola akun kasir.",
      fieldErrors: {},
    };
  }

  const fieldErrors = extractFieldErrors(data?.errors);

  if (Object.keys(fieldErrors).length > 0) {
    return {
      message: "Periksa kembali data yang Anda masukkan.",
      fieldErrors,
    };
  }

  return {
    message:
      (typeof data?.message === "string" && data.message) ||
      "Gagal memproses permintaan. Silakan coba lagi.",
    fieldErrors: {},
  };
}

function validateEmailField(rawValue) {
  const value = rawValue.trim();

  if (!value) {
    return "Email wajib diisi.";
  }

  if (value.length > EMAIL_MAX_LENGTH) {
    return `Email maksimal ${EMAIL_MAX_LENGTH} karakter.`;
  }

  if (/[\r\n]/.test(value)) {
    return "Format email tidak valid.";
  }

  const atIndex = value.lastIndexOf("@");

  if (atIndex <= 0 || atIndex === value.length - 1) {
    return "Format email tidak valid.";
  }

  const localPart = value.slice(0, atIndex);
  const domainPart = value.slice(atIndex + 1);
  const hasMatchingQuotes =
    localPart.startsWith('"') && localPart.endsWith('"');
  const hasUnmatchedQuote =
    localPart.startsWith('"') !== localPart.endsWith('"');

  if (hasUnmatchedQuote) {
    return "Format email tidak valid.";
  }

  if (
    !hasMatchingQuotes &&
    (localPart.includes("@") || /\s/.test(localPart))
  ) {
    return "Format email tidak valid.";
  }

  if (
    /\s/.test(domainPart) ||
    domainPart.includes("_") ||
    domainPart.startsWith(".") ||
    domainPart.endsWith(".") ||
    domainPart.includes("..")
  ) {
    return "Format email tidak valid.";
  }

  return "";
}

function validateCreateForm(form) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = "Nama wajib diisi.";
  } else if (form.name.trim().length > 100) {
    errors.name = "Nama maksimal 100 karakter.";
  }

  const emailError = validateEmailField(form.email);
  if (emailError) {
    errors.email = emailError;
  }

  if (!form.password) {
    errors.password = "Password wajib diisi.";
  } else if (form.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Password minimal ${PASSWORD_MIN_LENGTH} karakter.`;
  }

  if (!form.password_confirmation) {
    errors.password_confirmation = "Konfirmasi password wajib diisi.";
  } else if (form.password !== form.password_confirmation) {
    errors.password_confirmation = "Konfirmasi password tidak cocok.";
  }

  return errors;
}

function validateResetForm(form) {
  const errors = {};

  if (!form.password) {
    errors.password = "Password baru wajib diisi.";
  } else if (form.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Password minimal ${PASSWORD_MIN_LENGTH} karakter.`;
  }

  if (!form.password_confirmation) {
    errors.password_confirmation = "Konfirmasi password baru wajib diisi.";
  } else if (form.password !== form.password_confirmation) {
    errors.password_confirmation = "Konfirmasi password tidak cocok.";
  }

  return errors;
}

function FormField({
  id,
  label,
  type = "text",
  value,
  onChange,
  error,
  autoComplete,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`min-h-11 w-full rounded-kasirna-md border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent ${
          error ? "border-kasirna-danger" : "border-kasirna-border"
        }`}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-kasirna-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export default function CashierManagementPage({ onUnauthorized }) {
  const [cashiers, setCashiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [createErrors, setCreateErrors] = useState({});
  const [creating, setCreating] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [resetForm, setResetForm] = useState(INITIAL_RESET_FORM);
  const [resetErrors, setResetErrors] = useState({});
  const [resetRequestError, setResetRequestError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const requestSequenceRef = useRef(0);
  const mountedRef = useRef(false);
  const unauthorizedNotifiedRef = useRef(false);
  const createInFlightRef = useRef(false);
  const actionInFlightRef = useRef(false);
  const resetInFlightRef = useRef(false);

  const headingRef = useRef(null);
  const rowRefs = useRef(new Map());
  const actionButtonRefs = useRef(new Map());
  const pendingFocusRef = useRef(null);

  const notifyUnauthorized = useCallback(
    (message = SESSION_EXPIRED_MESSAGE) => {
      if (unauthorizedNotifiedRef.current) {
        return;
      }

      unauthorizedNotifiedRef.current = true;
      onUnauthorized?.(message);
    },
    [onUnauthorized],
  );

  const handleRequestError = useCallback(
    (error) => {
      if (error?.response?.status === 401) {
        notifyUnauthorized(SESSION_EXPIRED_MESSAGE);
      } else if (isInactiveAccountError(error)) {
        notifyUnauthorized(INACTIVE_ACCOUNT_MESSAGE);
      }

      return resolveApiError(error);
    },
    [notifyUnauthorized],
  );

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestSequenceRef.current += 1;
    };
  }, []);

  const loadCashiers = useCallback(
    async ({ showLoading = true } = {}) => {
      const requestId = requestSequenceRef.current + 1;
      requestSequenceRef.current = requestId;

      const isCurrentRequest = () =>
        mountedRef.current && requestSequenceRef.current === requestId;

      if (showLoading) {
        setLoading(true);
      }
      setLoadError("");

      try {
        const response = await api.get("/api/cashiers");

        if (!isCurrentRequest()) {
          return;
        }

        const rows = response.data?.data;
        setCashiers(Array.isArray(rows) ? rows : []);
        unauthorizedNotifiedRef.current = false;
      } catch (error) {
        if (!isCurrentRequest()) {
          return;
        }

        pendingFocusRef.current = null;
        setLoadError(handleRequestError(error).message);
      } finally {
        if (isCurrentRequest()) {
          setLoading(false);
        }
      }
    },
    [handleRequestError],
  );

  useEffect(() => {
    const requestId = requestSequenceRef.current + 1;
    requestSequenceRef.current = requestId;

    const isCurrentRequest = () =>
      mountedRef.current && requestSequenceRef.current === requestId;

    (async () => {
      try {
        const response = await api.get("/api/cashiers");

        if (!isCurrentRequest()) {
          return;
        }

        const rows = response.data?.data;
        setCashiers(Array.isArray(rows) ? rows : []);
        setLoadError("");
        unauthorizedNotifiedRef.current = false;
      } catch (error) {
        if (!isCurrentRequest()) {
          return;
        }

        setLoadError(handleRequestError(error).message);
      } finally {
        if (isCurrentRequest()) {
          setLoading(false);
        }
      }
    })();
  }, [handleRequestError]);

  useEffect(() => {
    const pending = pendingFocusRef.current;

    if (!pending || loading) {
      return;
    }

    pendingFocusRef.current = null;

    const actionButton = actionButtonRefs.current.get(
      `${pending.cashierId}:${pending.action}`,
    );

    if (actionButton) {
      actionButton.focus();
      return;
    }

    const row = rowRefs.current.get(pending.cashierId);

    if (row) {
      row.focus();
      return;
    }

    headingRef.current?.focus();
  }, [cashiers, loading]);

  function toggleCreateForm() {
    if (showCreateForm) {
      setCreateForm(INITIAL_CREATE_FORM);
    }
    setShowCreateForm(!showCreateForm);
    setCreateErrors({});
    setFeedback({ type: "", message: "" });
  }

  function updateCreateField(field, value) {
    setCreateForm((previous) => ({ ...previous, [field]: value }));
    setCreateErrors((previous) => {
      if (!previous[field]) {
        return previous;
      }

      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  async function handleCreate(event) {
    event.preventDefault();

    if (creating || createInFlightRef.current) {
      return;
    }

    setFeedback({ type: "", message: "" });

    const clientErrors = validateCreateForm(createForm);
    if (Object.keys(clientErrors).length > 0) {
      setCreateErrors(clientErrors);
      return;
    }

    createInFlightRef.current = true;
    setCreateErrors({});
    setCreating(true);

    try {
      const response = await api.post("/api/cashiers", {
        name: createForm.name.trim(),
        email: createForm.email.trim(),
        password: createForm.password,
        password_confirmation: createForm.password_confirmation,
      });

      setFeedback({
        type: "success",
        message: response.data?.message || "Akun kasir berhasil dibuat.",
      });
      setCreateForm(INITIAL_CREATE_FORM);
      setShowCreateForm(false);
      unauthorizedNotifiedRef.current = false;
      await loadCashiers({ showLoading: false });
    } catch (error) {
      const resolved = handleRequestError(error);
      setCreateErrors(resolved.fieldErrors);
      setFeedback({ type: "error", message: resolved.message });
    } finally {
      createInFlightRef.current = false;
      setCreating(false);
    }
  }

  function requestConfirm(type, cashier) {
    if (resetTarget || resetBusy || resetInFlightRef.current) {
      return;
    }

    setActionError("");
    setConfirmAction({ type, cashier });
    setFeedback({ type: "", message: "" });
  }

  function closeConfirmAction() {
    if (actionBusy || actionInFlightRef.current) {
      return;
    }

    setConfirmAction(null);
    setActionError("");
  }

  async function handleConfirmAction() {
    if (!confirmAction || actionBusy || actionInFlightRef.current) {
      return;
    }

    const { type, cashier } = confirmAction;
    actionInFlightRef.current = true;
    setActionBusy(true);
    setActionError("");

    try {
      const endpoint = type === "deactivate" ? "deactivate" : "reactivate";
      const response = await api.patch(
        `/api/cashiers/${cashier.id}/${endpoint}`,
      );

      pendingFocusRef.current = {
        cashierId: cashier.id,
        action: type === "deactivate" ? "reactivate" : "deactivate",
      };
      setFeedback({
        type: "success",
        message:
          response.data?.message ||
          (type === "deactivate"
            ? "Akun kasir berhasil dinonaktifkan."
            : "Akun kasir berhasil diaktifkan."),
      });
      setConfirmAction(null);
      unauthorizedNotifiedRef.current = false;
      await loadCashiers({ showLoading: false });
    } catch (error) {
      setActionError(handleRequestError(error).message);
    } finally {
      actionInFlightRef.current = false;
      setActionBusy(false);
    }
  }

  function openResetPassword(cashier) {
    if (confirmAction || actionBusy || actionInFlightRef.current) {
      return;
    }

    setResetTarget(cashier);
    setResetForm(INITIAL_RESET_FORM);
    setResetErrors({});
    setResetRequestError("");
    setFeedback({ type: "", message: "" });
  }

  function closeResetPassword() {
    if (resetBusy || resetInFlightRef.current) {
      return;
    }

    setResetTarget(null);
    setResetForm(INITIAL_RESET_FORM);
    setResetErrors({});
    setResetRequestError("");
  }

  function updateResetField(field, value) {
    setResetForm((previous) => ({ ...previous, [field]: value }));
    setResetErrors((previous) => {
      if (!previous[field]) {
        return previous;
      }

      const next = { ...previous };
      delete next[field];
      return next;
    });
    setResetRequestError("");
  }

  async function handleResetPassword(event) {
    event.preventDefault();

    if (!resetTarget || resetBusy || resetInFlightRef.current) {
      return;
    }

    const target = resetTarget;
    setResetRequestError("");

    const clientErrors = validateResetForm(resetForm);
    if (Object.keys(clientErrors).length > 0) {
      setResetErrors(clientErrors);
      return;
    }

    resetInFlightRef.current = true;
    setResetErrors({});
    setResetBusy(true);

    try {
      const response = await api.put(
        `/api/cashiers/${target.id}/password`,
        {
          password: resetForm.password,
          password_confirmation: resetForm.password_confirmation,
        },
      );

      pendingFocusRef.current = {
        cashierId: target.id,
        action: "reset",
      };
      setFeedback({
        type: "success",
        message: response.data?.message || "Password kasir berhasil direset.",
      });
      setResetTarget(null);
      setResetForm(INITIAL_RESET_FORM);
      unauthorizedNotifiedRef.current = false;
      await loadCashiers({ showLoading: false });
    } catch (error) {
      const resolved = handleRequestError(error);
      setResetErrors(resolved.fieldErrors);
      setResetRequestError(resolved.message);
    } finally {
      resetInFlightRef.current = false;
      setResetBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
              Manajemen
            </p>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text outline-none sm:text-3xl"
            >
              Kelola Akun Kasir
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
              Buat akun kasir, nonaktifkan atau aktifkan kembali akses, dan reset
              password. Hanya Owner aktif yang dapat mengakses halaman ini.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row lg:shrink-0">
            <button
              type="button"
              onClick={() => loadCashiers()}
              disabled={loading}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Muat ulang
            </button>
            <button
              type="button"
              onClick={toggleCreateForm}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90"
            >
              {showCreateForm ? "Tutup form" : "Tambah Kasir"}
            </button>
          </div>
        </div>
      </header>

      {feedback.message && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-kasirna-md border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger"
              : "border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          noValidate
          className="space-y-4 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5"
        >
          <div>
            <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">
              Buat akun kasir baru
            </h3>
            <p className="mt-1 text-xs text-kasirna-text-muted">
              Akun baru selalu dibuat aktif dengan role kasir.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="cashier-name"
              label="Nama"
              value={createForm.name}
              onChange={(value) => updateCreateField("name", value)}
              error={createErrors.name}
              autoComplete="name"
            />
            <FormField
              id="cashier-email"
              label="Email"
              type="email"
              value={createForm.email}
              onChange={(value) => updateCreateField("email", value)}
              error={createErrors.email}
              autoComplete="email"
            />
            <FormField
              id="cashier-password"
              label="Password"
              type="password"
              value={createForm.password}
              onChange={(value) => updateCreateField("password", value)}
              error={createErrors.password}
              autoComplete="new-password"
            />
            <FormField
              id="cashier-password-confirmation"
              label="Konfirmasi password"
              type="password"
              value={createForm.password_confirmation}
              onChange={(value) =>
                updateCreateField("password_confirmation", value)
              }
              error={createErrors.password_confirmation}
              autoComplete="new-password"
            />
          </div>

          <p className="text-xs text-kasirna-text-muted">
            Password minimal {PASSWORD_MIN_LENGTH} karakter.
          </p>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={toggleCreateForm}
              disabled={creating}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? "Menyimpan..." : "Simpan Kasir"}
            </button>
          </div>
        </form>
      )}

      <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel">
        <div className="w-full min-w-0 overflow-x-auto p-4 sm:p-5">
          <table className="block w-full text-left text-sm lg:table lg:min-w-[820px]">
            <thead className="hidden lg:table-header-group">
              <tr className="border-b border-kasirna-border bg-kasirna-bg/60 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Dibuat</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="block space-y-3 lg:table-row-group lg:space-y-0 lg:divide-y lg:divide-kasirna-border">
              {loading ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={5}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    Memuat akun kasir...
                  </td>
                </tr>
              ) : loadError ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={5}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    <p role="alert" className="text-sm text-kasirna-danger">
                      {loadError}
                    </p>
                    <button
                      type="button"
                      onClick={() => loadCashiers()}
                      className="mt-3 inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                    >
                      Coba lagi
                    </button>
                  </td>
                </tr>
              ) : cashiers.length === 0 ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={5}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    Belum ada akun kasir. Tambahkan akun kasir pertama untuk
                    mulai.
                  </td>
                </tr>
              ) : (
                cashiers.map((cashier) => (
                  <tr
                    key={cashier.id}
                    ref={(node) => {
                      if (node) {
                        rowRefs.current.set(cashier.id, node);
                      } else {
                        rowRefs.current.delete(cashier.id);
                      }
                    }}
                    tabIndex={-1}
                    className="block rounded-kasirna-md border border-kasirna-border bg-kasirna-raised/60 p-4 text-kasirna-text outline-none lg:table-row lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:transition-colors lg:hover:bg-kasirna-raised/50"
                  >
                    <td className="block min-w-0 lg:table-cell lg:px-4 lg:py-3.5">
                      <span className="mb-1 block text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Nama
                      </span>
                      <span className="break-words font-semibold text-kasirna-text">
                        {cashier.name}
                      </span>
                    </td>
                    <td className="mt-2 flex items-start justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Email
                      </span>
                      <span className="min-w-0 break-all text-right text-kasirna-text-secondary lg:break-words lg:text-left">
                        {cashier.email}
                      </span>
                    </td>
                    <td className="mt-2 flex items-center justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Status
                      </span>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          cashier.is_active
                            ? "border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success"
                            : "border-kasirna-border bg-kasirna-raised text-kasirna-text-muted"
                        }`}
                      >
                        {cashier.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="mt-2 flex items-start justify-between gap-3 lg:table-cell lg:whitespace-nowrap lg:px-4 lg:py-3.5 lg:text-left">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Dibuat
                      </span>
                      <span className="min-w-0 text-right text-kasirna-text-secondary lg:text-left">
                        {formatCashierTimestamp(cashier.created_at)}
                      </span>
                    </td>
                    <td className="mt-4 border-t border-kasirna-border pt-3 lg:table-cell lg:border-0 lg:px-4 lg:py-3.5 lg:text-right">
                      <div className="flex flex-wrap gap-2 lg:justify-end">
                        {cashier.is_active ? (
                          <button
                            type="button"
                            ref={(node) => {
                              const key = `${cashier.id}:deactivate`;
                              if (node) {
                                actionButtonRefs.current.set(key, node);
                              } else {
                                actionButtonRefs.current.delete(key);
                              }
                            }}
                            onClick={() =>
                              requestConfirm("deactivate", cashier)
                            }
                            className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg"
                          >
                            Nonaktifkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            ref={(node) => {
                              const key = `${cashier.id}:reactivate`;
                              if (node) {
                                actionButtonRefs.current.set(key, node);
                              } else {
                                actionButtonRefs.current.delete(key);
                              }
                            }}
                            onClick={() =>
                              requestConfirm("reactivate", cashier)
                            }
                            className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3 py-2 text-xs font-medium text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg"
                          >
                            Aktifkan
                          </button>
                        )}
                        <button
                          type="button"
                          ref={(node) => {
                            const key = `${cashier.id}:reset`;
                            if (node) {
                              actionButtonRefs.current.set(key, node);
                            } else {
                              actionButtonRefs.current.delete(key);
                            }
                          }}
                          onClick={() => openResetPassword(cashier)}
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                        >
                          Reset password
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!loading && !loadError && (
        <p className="text-xs text-kasirna-text-muted">
          Total {cashiers.length} akun kasir.
        </p>
      )}

      {confirmAction && (
        <AccessibleDialog
          labelledBy="cashier-confirm-title"
          describedBy="cashier-confirm-description"
          closeDisabled={actionBusy}
          onClose={closeConfirmAction}
          className="max-h-[calc(100vh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 text-kasirna-text shadow-2xl sm:p-6"
        >
          <h3
            id="cashier-confirm-title"
            className="text-lg font-semibold text-kasirna-text"
          >
            {confirmAction.type === "deactivate"
              ? "Nonaktifkan akun kasir?"
              : "Aktifkan kembali akun kasir?"}
          </h3>
          <p
            id="cashier-confirm-description"
            className="text-sm leading-relaxed text-kasirna-text-secondary"
          >
            {confirmAction.type === "deactivate"
              ? `Akun ${confirmAction.cashier.name} (${confirmAction.cashier.email}) akan menjadi tidak aktif. Kasir ini tidak dapat login atau mengakses aplikasi sampai akun diaktifkan kembali.`
              : `Akun ${confirmAction.cashier.name} (${confirmAction.cashier.email}) akan diaktifkan kembali dan dapat login menggunakan password yang berlaku.`}
          </p>

          {actionError && (
            <p
              role="alert"
              className="rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3.5 py-2.5 text-xs text-kasirna-danger"
            >
              {actionError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={actionBusy}
              onClick={closeConfirmAction}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmAction}
              className={`inline-flex min-h-11 items-center justify-center rounded-kasirna-md px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${
                confirmAction.type === "deactivate"
                  ? "bg-kasirna-danger"
                  : "bg-kasirna-accent"
              }`}
            >
              {actionBusy
                ? "Memproses..."
                : confirmAction.type === "deactivate"
                  ? "Ya, nonaktifkan"
                  : "Ya, aktifkan"}
            </button>
          </div>
        </AccessibleDialog>
      )}

      {resetTarget && (
        <AccessibleDialog
          as="form"
          labelledBy="cashier-reset-title"
          describedBy="cashier-reset-description"
          closeDisabled={resetBusy}
          onClose={closeResetPassword}
          onSubmit={handleResetPassword}
          noValidate
          className="max-h-[calc(100vh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 text-kasirna-text shadow-2xl sm:p-6"
        >
          <div>
            <h3
              id="cashier-reset-title"
              className="text-lg font-semibold text-kasirna-text"
            >
              Reset password kasir
            </h3>
            <p
              id="cashier-reset-description"
              className="mt-1 text-sm text-kasirna-text-secondary"
            >
              Atur password baru untuk {resetTarget.name} (
              {resetTarget.email}).
            </p>
          </div>

          <FormField
            id="reset-password"
            label="Password baru"
            type="password"
            value={resetForm.password}
            onChange={(value) => updateResetField("password", value)}
            error={resetErrors.password}
            autoComplete="new-password"
          />
          <FormField
            id="reset-password-confirmation"
            label="Konfirmasi password baru"
            type="password"
            value={resetForm.password_confirmation}
            onChange={(value) => updateResetField("password_confirmation", value)}
            error={resetErrors.password_confirmation}
            autoComplete="new-password"
          />

          <p className="text-xs text-kasirna-text-muted">
            Password minimal {PASSWORD_MIN_LENGTH} karakter. Password lama tidak
            ditampilkan.
          </p>

          {resetRequestError && (
            <p
              role="alert"
              className="rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3.5 py-2.5 text-xs text-kasirna-danger"
            >
              {resetRequestError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={resetBusy}
              onClick={closeResetPassword}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={resetBusy}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resetBusy ? "Menyimpan..." : "Simpan password"}
            </button>
          </div>
        </AccessibleDialog>
      )}
    </div>
  );
}
