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
      <label htmlFor={id} className="mb-1.5 block text-sm text-slate-300">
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
        className={`w-full rounded-lg border bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500 ${
          error ? "border-rose-500" : "border-slate-700"
        }`}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-rose-400">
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-semibold outline-none"
          >
            Kelola Akun Kasir
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Buat akun kasir, nonaktifkan atau aktifkan kembali akses, dan reset
            password. Hanya Owner aktif yang dapat mengakses halaman ini.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => loadCashiers()}
            disabled={loading}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Muat ulang
          </button>
          <button
            type="button"
            onClick={toggleCreateForm}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            {showCreateForm ? "Tutup form" : "Tambah Kasir"}
          </button>
        </div>
      </div>

      {feedback.message && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-rose-500/40 bg-rose-950/40 text-rose-300"
              : "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          noValidate
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5"
        >
          <div>
            <h3 className="font-semibold">Buat akun kasir baru</h3>
            <p className="mt-1 text-xs text-slate-400">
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

          <p className="text-xs text-slate-400">
            Password minimal {PASSWORD_MIN_LENGTH} karakter.
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={toggleCreateForm}
              disabled={creating}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? "Menyimpan..." : "Simpan Kasir"}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
        <table className="min-w-full divide-y divide-slate-800 text-sm">
          <thead className="bg-slate-950/60 text-left text-xs font-semibold uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Dibuat</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  Memuat akun kasir...
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center">
                  <p role="alert" className="text-sm text-rose-300">
                    {loadError}
                  </p>
                  <button
                    type="button"
                    onClick={() => loadCashiers()}
                    className="mt-3 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Coba lagi
                  </button>
                </td>
              </tr>
            ) : cashiers.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-slate-400"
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
                  className="outline-none hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3 font-medium text-slate-100">
                    {cashier.name}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {cashier.email}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        cashier.is_active
                          ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                          : "border border-slate-600/40 bg-slate-700/40 text-slate-300"
                      }`}
                    >
                      {cashier.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                    {formatCashierTimestamp(cashier.created_at)}
                  </td>
                  <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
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
                        className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50"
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
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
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
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                    >
                      Reset password
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && !loadError && (
        <p className="text-xs text-slate-500">
          Total {cashiers.length} akun kasir.
        </p>
      )}

      {confirmAction && (
        <AccessibleDialog
          labelledBy="cashier-confirm-title"
          describedBy="cashier-confirm-description"
          closeDisabled={actionBusy}
          onClose={closeConfirmAction}
          className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
        >
          <h3 id="cashier-confirm-title" className="font-semibold">
            {confirmAction.type === "deactivate"
              ? "Nonaktifkan akun kasir?"
              : "Aktifkan kembali akun kasir?"}
          </h3>
          <p
            id="cashier-confirm-description"
            className="text-sm leading-relaxed text-slate-300"
          >
            {confirmAction.type === "deactivate"
              ? `Akun ${confirmAction.cashier.name} (${confirmAction.cashier.email}) akan menjadi tidak aktif. Kasir ini tidak dapat login atau mengakses aplikasi sampai akun diaktifkan kembali.`
              : `Akun ${confirmAction.cashier.name} (${confirmAction.cashier.email}) akan diaktifkan kembali dan dapat login menggunakan password yang berlaku.`}
          </p>

          {actionError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-300"
            >
              {actionError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={actionBusy}
              onClick={closeConfirmAction}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmAction}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                confirmAction.type === "deactivate"
                  ? "bg-rose-600 hover:bg-rose-500"
                  : "bg-emerald-600 hover:bg-emerald-500"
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
          className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl"
        >
          <div>
            <h3 id="cashier-reset-title" className="font-semibold">
              Reset password kasir
            </h3>
            <p
              id="cashier-reset-description"
              className="mt-1 text-sm text-slate-400"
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
            onChange={(value) =>
              updateResetField("password_confirmation", value)
            }
            error={resetErrors.password_confirmation}
            autoComplete="new-password"
          />

          <p className="text-xs text-slate-400">
            Password minimal {PASSWORD_MIN_LENGTH} karakter. Password lama tidak
            ditampilkan.
          </p>

          {resetRequestError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-300"
            >
              {resetRequestError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={resetBusy}
              onClick={closeResetPassword}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={resetBusy}
              className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {resetBusy ? "Menyimpan..." : "Simpan password"}
            </button>
          </div>
        </AccessibleDialog>
      )}
    </div>
  );
}
