"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X, ArrowLeft, Mail, UserCheck, FileText, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { STORAGE_KEYS } from "@/lib/constants";
import { normalizeEmail, validateEmail } from "@/lib/email-validation";
import { mapRegisterServerError, validateRegisterForm, type RegisterFieldErrors } from "@/lib/register-validation";
import { useModalA11y } from "@/hooks/use-modal-a11y";
import { showComingSoon } from "@/lib/toast-helpers";
import { startOAuthFlow } from "@/services/auth.service";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SocialLoginButton } from "@/components/auth/social-login-button";
import { RoleCard, roleNameToRoleType } from "@/components/auth/role-card";

import { OtpInput } from "@/components/auth/otp-input";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { AuthIconHeader } from "@/components/auth/auth-icon-header";
import { MailIcon } from "@/components/icons";
import type { RoleType } from "@/components/auth/role-card";
import {
    authErrorMessage,
    isRegistrationExpiredError,
    REGISTRATION_EXPIRED_MESSAGE,
    translateOtpErrorMessage,
    useLogin,
    useRegisterRequest,
    useRegister,
    useSelectRole,
} from "@/hooks/queries/use-auth";
import { authService, getDeviceInfo } from "@/services/auth.service";
import type { UnifiedRole, SystemRoleOption } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { AUTH_ROUTES, getRoleHomeRoute, normalizeRole } from "@/lib/routes";
import { ApiError } from "@/lib/errors";

// ─── Types ──────────────────────────────────────────────────────────────────

type ModalView =
    | "login"
    | "login-role"
    | "login-org"
    | "register"
    | "register-form"
    | "register-otp"
    | "register-success";

interface AuthModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialMode?: "login" | "register";
}

/** Map backend role_name to RoleCard display type (SSOT ở role-card.tsx). */
const toRoleType = (roleName: string): RoleType => roleNameToRoleType(roleName);

// ─── Progress Bar ───────────────────────────────────────────────────────────

const REGISTER_STEPS = [
    { label: "Phương thức", icon: Mail },
    { label: "Thông tin", icon: FileText },
    { label: "Xác thực", icon: ShieldCheck },
];

function StepProgress({ currentStep }: { currentStep: number }) {
    return (
        <div className="mb-8">
            <p className="text-center text-sm text-muted-foreground mb-5">3 bước dễ dàng</p>
            <div className="flex items-start">
                {REGISTER_STEPS.map(({ label, icon: Icon }, i) => {
                    const isDone = i < currentStep;
                    const isActive = i === currentStep;

                    return (
                        <div key={label} className="flex items-start flex-1">
                            {/* Step */}
                            <div className="flex flex-col items-center flex-1">
                                <div className={cn(
                                    "flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-300",
                                    isDone && "bg-primary text-primary-foreground",
                                    isActive && "bg-primary text-primary-foreground ring-4 ring-primary/20",
                                    !isDone && !isActive && "bg-muted text-muted-foreground",
                                )}>
                                    {isDone ? (
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                        </svg>
                                    ) : (
                                        <Icon className="w-5 h-5" />
                                    )}
                                </div>
                                <span className={cn(
                                    "mt-2 text-[11px] font-medium",
                                    (isDone || isActive) ? "text-primary" : "text-muted-foreground",
                                )}>
                                    {label}
                                </span>
                            </div>

                            {/* Connector */}
                            {i < REGISTER_STEPS.length - 1 && (
                                <div className="flex-shrink-0 w-8 mt-5">
                                    <div className={cn(
                                        "h-0.5 w-full rounded-full transition-all duration-500",
                                        i < currentStep ? "bg-primary" : "bg-border",
                                    )} />
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// ─── Main Modal ─────────────────────────────────────────────────────────────

export function AuthModal({ isOpen, onClose, initialMode = "login" }: AuthModalProps) {
    const [view, setView] = useState<ModalView>(initialMode);
    const [mounted, setMounted] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    // Register state
    const [registerEmail, setRegisterEmail] = useState("");

    useEffect(() => { setMounted(true); }, []);

    useEffect(() => {
        if (isOpen) {
            setView(initialMode);
            setShowConfirm(false);
        }
    }, [isOpen, initialMode]);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = "hidden";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [isOpen]);

    // Can close instantly on login/register start screens, otherwise confirm
    const isStartScreen = view === "login" || view === "register" || view === "register-success";

    const handleRequestClose = useCallback(() => {
        if (isStartScreen) {
            onClose();
        } else {
            setShowConfirm(true);
        }
    }, [isStartScreen, onClose]);

    const handleConfirmClose = useCallback(() => {
        setShowConfirm(false);
        onClose();
    }, [onClose]);

    const handleActualClose = useCallback(() => {
        onClose();
    }, [onClose]);

    // G-02: Esc đóng modal (hoặc đóng hộp xác nhận nếu đang mở), Tab xoay vòng trong modal, trả focus khi đóng.
    useModalA11y(
        mounted && isOpen,
        rootRef,
        () => (showConfirm ? setShowConfirm(false) : handleRequestClose()),
        showConfirm,
    );

    if (!mounted || !isOpen) return null;

    // Back button logic
    const backMap: Partial<Record<ModalView, ModalView>> = {
        "login-role": "login",
        "login-org": "login-role",
        "register-form": "register",
        "register-otp": "register-form",
    };
    const canGoBack = view in backMap;

    // Register step index
    const registerStepMap: Partial<Record<ModalView, number>> = {
        register: 0,
        "register-form": 1,
        "register-otp": 2,
    };
    const isRegisterFlow = view in registerStepMap;

    const modalContent = (
        <div
            ref={rootRef}
            role="dialog"
            aria-modal="true"
            aria-label={isRegisterFlow || view === "register-success" ? "Đăng ký tài khoản" : "Đăng nhập"}
            tabIndex={-1}
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 outline-none"
        >
            {/* Backdrop - no close on click */}
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

            {/* Confirm dialog */}
            {showConfirm && (
                <div role="alertdialog" aria-modal="true" aria-label="Thoát đăng ký?" className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/30" />
                    <div className="relative bg-card rounded-2xl border border-border shadow-overlay p-6 max-w-sm w-full text-center">
                        <h3 className="text-lg font-semibold text-foreground mb-2">Thoát đăng ký?</h3>
                        <p className="text-sm text-muted-foreground mb-6">Các lựa chọn của bạn sẽ không được lưu.</p>
                        <div className="flex gap-3">
                            <Button
                                variant="outline"
                                className="flex-1 h-11"
                                onClick={() => setShowConfirm(false)}
                            >
                                Ở lại
                            </Button>
                            <Button
                                variant="destructive"
                                className="flex-1 h-11"
                                onClick={handleConfirmClose}
                            >
                                Thoát
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal */}
            <div className="relative w-full max-w-[546px] bg-card rounded-3xl border border-border shadow-overlay max-h-[90vh] overflow-y-auto scrollbar-hide" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
                {/* Header buttons */}
                <div className="sticky top-0 z-10 flex items-center justify-between px-8 pt-6 bg-card rounded-t-3xl">
                    {canGoBack ? (
                        <button
                            onClick={() => setView(backMap[view]!)}
                            className="p-2 -ml-2 rounded-full hover:bg-muted transition-colors"
                            aria-label="Quay lại"
                        >
                            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
                        </button>
                    ) : (
                        <div />
                    )}
                    <button
                        onClick={handleRequestClose}
                        className="p-2 -mr-2 rounded-full hover:bg-muted transition-colors"
                        aria-label="Đóng"
                    >
                        <X className="w-5 h-5 text-muted-foreground" />
                    </button>
                </div>

                {/* Content */}
                <div className="px-10 pb-8 pt-2">
                    {/* Logo */}
                    <div className={cn("text-center", isRegisterFlow ? "mb-4" : "mb-6")}>
                        <p className="text-3xl font-bold text-primary">ForteX</p>
                        <p className="text-xs tracking-[0.2em] text-muted-foreground dark:text-slate-400 mt-1 uppercase">
                            Learn · Leap · Lead
                        </p>
                    </div>

                    {/* Register progress - between logo and form */}
                    {isRegisterFlow && (
                        <StepProgress currentStep={registerStepMap[view]!} />
                    )}

                    {/* Views */}
                    {view === "login" && (
                        <LoginView
                            onClose={handleActualClose}
                            onSwitchToRegister={() => setView("register")}
                            onLoginSuccess={(nextStep) => {
                                if (nextStep === "needs-role") {
                                    setView("login-role");
                                } else if (nextStep === "direct") {
                                    handleActualClose();
                                    // Use setTimeout to ensure state is updated before navigation
                                    setTimeout(() => {
                                        const currentRole = useAuthStore.getState().activeRole;
                                        const normalizedRole = normalizeRole(currentRole);
                                        if (normalizedRole) {
                                            window.location.href = getRoleHomeRoute(normalizedRole);
                                        } else {
                                            // No role set, go to role selection
                                            window.location.href = AUTH_ROUTES.LOGIN_ROLE;
                                        }
                                    }, 100);
                                } else if (nextStep === "select-org") {
                                    setView("login-org");
                                } else {
                                    setView("login-role");
                                }
                            }}
                        />
                    )}
                    {view === "login-role" && (
                        <LoginRoleView
                            onNext={() => setView("login-org")}
                            onComplete={handleActualClose}
                        />
                    )}
                    {view === "login-org" && (
                        <LoginOrgView onClose={handleActualClose} />
                    )}
                    {view === "register" && (
                        <RegisterMethodView
                            onSwitchToLogin={() => setView("login")}
                            onEmailSelected={() => setView("register-form")}
                        />
                    )}
                    {view === "register-form" && (
                        <RegisterFormView
                            onSwitchToLogin={() => setView("login")}
                            onNext={(email) => {
                                setRegisterEmail(email);
                                setView("register-otp");
                            }}
                        />
                    )}
                    {view === "register-otp" && (
                        <RegisterOtpView
                            email={registerEmail}
                            onSuccess={() => setView("register-success")}
                            onExpired={() => setView("register-form")}
                        />
                    )}
                    {view === "register-success" && (
                        <RegisterSuccessView
                            onLogin={() => setView("login")}
                            onClose={handleActualClose}
                        />
                    )}
                </div>
            </div>
        </div>
    );

    return createPortal(modalContent, document.body);
}

// ─── LOGIN VIEW ─────────────────────────────────────────────────────────────

function LoginView({
    onClose,
    onSwitchToRegister,
    onLoginSuccess,
}: {
    onClose: () => void;
    onSwitchToRegister: () => void;
    onLoginSuccess: (nextStep: "direct" | "select-role" | "select-org" | "needs-role") => void;
}) {
    const loginMutation = useLogin();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [rememberMe, setRememberMe] = useState(false);
    const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        // noValidate trên <form>: lỗi hiện bằng tiếng Việt như trang /login, không dùng tooltip tiếng Anh của trình duyệt (G-02).
        const nextErrors = {
            email: validateEmail(email),
            password: password ? undefined : "Vui lòng nhập mật khẩu",
        };
        if (nextErrors.email || nextErrors.password) {
            setErrors(nextErrors);
            return;
        }
        loginMutation.mutate(
            { email: email.trim(), password, device_info: getDeviceInfo() },
            {
                onSuccess: (response) => {
                    const data = response.data;

                    // User chưa có role → redirect chọn role đăng ký
                    if (data.needs_role_registration) {
                        onLoginSuccess("needs-role");
                        return;
                    }

                    // Direct login (1 role, có access_token) → vào app
                    if (data.access_token && !data.session_token) {
                        onLoginSuccess("direct");
                        return;
                    }

                    // Multi-role → có session_token + roles → chọn role
                    if (data.session_token && data.roles && data.roles.length > 0) {
                        onLoginSuccess("select-role");
                        return;
                    }

                    // Fallback
                    onLoginSuccess("direct");
                },
            }
        );
    };

    return (
        <>
            <h1 className="mb-1 text-center text-xl font-semibold text-foreground">Đăng nhập</h1>
            <p className="mb-6 text-center text-sm text-muted-foreground">Chào mừng bạn quay trở lại</p>

            <form method="post" onSubmit={handleSubmit} className="space-y-4" noValidate>
                <Input
                    type="email"
                    label="Email"
                    placeholder="Nhập email của bạn"
                    name="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                        setEmail(e.target.value);
                        setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    error={errors.email}
                    className="h-12"
                    required
                />
                <Input
                    type="password"
                    label="Mật khẩu"
                    placeholder="Nhập mật khẩu"
                    name="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors((prev) => ({ ...prev, password: undefined }));
                    }}
                    error={errors.password}
                    className="h-12"
                    required
                />
                <div className="flex items-center justify-between">
                    <div className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
                        <Checkbox id="auth-modal-remember-me" checked={rememberMe} onCheckedChange={(checked) => setRememberMe(checked === true)} />
                        <label htmlFor="auth-modal-remember-me" className="cursor-pointer">Nhớ mật khẩu</label>
                    </div>
                    <Link
                        href={AUTH_ROUTES.FORGOT_PASSWORD}
                        className="text-sm font-medium text-primary hover:underline"
                        onClick={onClose}
                    >
                        Quên mật khẩu?
                    </Link>
                </div>
                <Button type="submit" className="h-12 w-full" disabled={loginMutation.isPending}>
                    {loginMutation.isPending ? "Đang đăng nhập..." : "Đăng nhập"}
                </Button>
            </form>

            <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-sm text-muted-foreground">hoặc đăng nhập với</span>
                <div className="h-px flex-1 bg-border" />
            </div>

            {/* Social icons only - no text */}
            <div className="flex justify-center gap-4">
                {(["google", "facebook", "github"] as const).map((provider) => (
                    <SocialLoginButton key={provider} provider={provider} onClick={() => startOAuthFlow(provider)} iconOnly />
                ))}
                <SocialLoginButton provider="apple" onClick={showComingSoon} iconOnly />
            </div>

            <p className="mt-6 text-center text-sm text-muted-foreground">
                Chưa có tài khoản?{" "}
                <button type="button" onClick={onSwitchToRegister} className="font-medium text-primary hover:underline">
                    Đăng ký
                </button>
            </p>
        </>
    );
}

// ─── LOGIN ROLE VIEW ────────────────────────────────────────────────────────

function LoginRoleView({ onNext: _onNext, onComplete }: { onNext: () => void; onComplete: () => void }) {
    const router = useRouter();
    const { roles: unifiedRoles, sessionToken, isAuthenticated } = useAuthStore();
    const selectRoleMutation = useSelectRole();
    const [selectedRole, setSelectedRole] = useState<UnifiedRole | null>(null);
    const [showAddRole, setShowAddRole] = useState(false);
    const [allSystemRoles, setAllSystemRoles] = useState<SystemRoleOption[]>([]);
    const [selectedSystemRole, setSelectedSystemRole] = useState<SystemRoleOption | null>(null);
    const [loadingRoles, setLoadingRoles] = useState(false);

    const hasRoles = unifiedRoles.length > 0;
    const isAlreadyCompleted = isAuthenticated && !sessionToken;

    // 0 roles → fetch all available system roles
    useEffect(() => {
        if (!hasRoles) fetchAllSystemRoles();
    }, [hasRoles]);

    useEffect(() => {
        if (unifiedRoles.length > 0 && !selectedRole) setSelectedRole(unifiedRoles[0]);
    }, [unifiedRoles, selectedRole]);

    // If already logged in with token (direct login), just navigate
    useEffect(() => {
        if (isAlreadyCompleted && !selectRoleMutation.isPending) {
            onComplete();
            const currentRole = useAuthStore.getState().activeRole;
            router.push(getRoleHomeRoute(currentRole));
        }
    }, [isAlreadyCompleted, selectRoleMutation.isPending, onComplete, router]);

    async function fetchAllSystemRoles() {
        setLoadingRoles(true);
        try {
            const data = await authService.getAllSystemRoles();
            setAllSystemRoles(data.system_roles || []);
        } catch { setAllSystemRoles([]); }
        finally { setLoadingRoles(false); }
    }

    const existingRoleNames = unifiedRoles.map((r) => r.role_name.toUpperCase());
    const availableNewRoles = allSystemRoles.filter((r) => !existingRoleNames.includes(r.name.toUpperCase()));
    const isNewRoleMode = !hasRoles || showAddRole;

    const handleContinue = async () => {
        if (selectedRole) {
            selectRoleMutation.mutate(
                { roleId: selectedRole.id, roleType: selectedRole.type, organizationId: selectedRole.organization_id },
                {
                    onSuccess: () => {
                        onComplete();
                    },
                }
            );
        } else if (selectedSystemRole) {
            selectRoleMutation.mutate(
                { roleId: selectedSystemRole.id, roleType: "system" },
                {
                    onSuccess: () => {
                        onComplete();
                    },
                }
            );
        }
    };

    const title = !hasRoles ? "Chọn vai trò của bạn" : showAddRole ? "Thêm vai trò mới" : "Đăng nhập với tư cách:";
    const subtitle = !hasRoles ? "Chọn vai trò để bắt đầu" : showAddRole ? "Chọn vai trò bạn muốn thêm" : "Chọn vai trò của bạn để tiếp tục";

    return (
        <>
            <h1 className="mb-1 text-center text-xl font-semibold text-foreground">{title}</h1>
            <p className="mb-6 text-center text-sm text-muted-foreground">{subtitle}</p>

            <div className="space-y-3" role="radiogroup" aria-label="Chọn vai trò">
                {isNewRoleMode ? (
                    loadingRoles ? (
                        <div className="flex justify-center py-4">
                            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
                        </div>
                    ) : availableNewRoles.length > 0 ? (
                        availableNewRoles.map((role) => (
                            <RoleCard
                                key={role.id}
                                role={toRoleType(role.name)}
                                selected={selectedSystemRole?.id === role.id}
                                onClick={() => { setSelectedSystemRole(role); setSelectedRole(null); }}
                            />
                        ))
                    ) : (
                        <p className="text-center text-sm text-muted-foreground">
                            {showAddRole ? "Bạn đã có tất cả vai trò." : "Không tìm thấy vai trò nào."}
                        </p>
                    )
                ) : (
                    unifiedRoles.map((role) => (
                        <RoleCard
                            key={role.id}
                            role={toRoleType(role.role_name)}
                            selected={selectedRole?.id === role.id}
                            onClick={() => { setSelectedRole(role); setSelectedSystemRole(null); }}
                            label={role.display_name}
                            subtitle={role.type === "organization" && role.organization_name ? role.organization_name : undefined}
                        />
                    ))
                )}
            </div>

            <div className="mt-6 space-y-3">
                <Button
                    onClick={handleContinue}
                    disabled={(!selectedRole && !selectedSystemRole) || selectRoleMutation.isPending}
                    className="h-12 w-full"
                >
                    {selectRoleMutation.isPending ? "Đang xử lý..." : "Tiếp tục"}
                </Button>

                {hasRoles && !showAddRole && (
                    <Button variant="outline" onClick={() => { setShowAddRole(true); setSelectedRole(null); if (allSystemRoles.length === 0) fetchAllSystemRoles(); }} className="h-12 w-full">
                        + Thêm vai trò mới
                    </Button>
                )}

                {showAddRole && (
                    <Button variant="outline" onClick={() => { setShowAddRole(false); setSelectedSystemRole(null); setSelectedRole(unifiedRoles[0] || null); }} className="h-12 w-full">
                        Quay lại chọn vai trò
                    </Button>
                )}
            </div>
        </>
    );
}

// ─── LOGIN ORG VIEW ─────────────────────────────────────────────────────────

/**
 * LoginOrgView - DEPRECATED
 * Org selection is now embedded in the unified role selection.
 * Org roles appear as "Role - OrgName" in LoginRoleView.
 */
function LoginOrgView({ onClose }: { onClose: () => void }) {
    const router = useRouter();

    useEffect(() => {
        onClose();
        router.push(getRoleHomeRoute(useAuthStore.getState().activeRole));
    }, [onClose, router]);

    return (
        <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
        </div>
    );
}

// ─── REGISTER METHOD VIEW ───────────────────────────────────────────────────

function RegisterMethodView({
    onSwitchToLogin,
    onEmailSelected,
}: {
    onSwitchToLogin: () => void;
    onEmailSelected: () => void;
}) {
    return (
        <>
            <h1 className="mb-1 text-center text-xl font-semibold text-foreground">
                Đăng ký tài khoản
            </h1>
            <p className="mb-6 text-center text-sm text-muted-foreground">Chọn phương thức đăng ký</p>

            <div className="space-y-3">
                <SocialLoginButton provider="google" onClick={() => startOAuthFlow("google")} />
                <SocialLoginButton provider="facebook" onClick={() => startOAuthFlow("facebook")} />
                <SocialLoginButton provider="apple" onClick={showComingSoon} />
                <SocialLoginButton provider="github" onClick={() => startOAuthFlow("github")} />
                <SocialLoginButton provider="email" onClick={onEmailSelected} />
            </div>

            <p className="mt-6 text-center text-sm text-muted-foreground">
                Bạn đã có tài khoản?{" "}
                <button type="button" onClick={onSwitchToLogin} className="font-medium text-primary hover:underline">
                    Đăng nhập
                </button>
            </p>
        </>
    );
}

// ─── REGISTER FORM VIEW ─────────────────────────────────────────────────────

function RegisterFormView({
    onSwitchToLogin,
    onNext,
}: {
    onSwitchToLogin: () => void;
    onNext: (email: string) => void;
}) {
    const registerRequest = useRegisterRequest();
    const [formData, setFormData] = useState({
        username: "",
        firstName: "",
        lastName: "",
        email: "",
        password: "",
        confirmPassword: "",
    });
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});

    // Đăng ký chờ hết hạn (RegisterOtpView nhận 410): điền sẵn email một lần, như trang /register/form.
    useEffect(() => {
        const prefill = sessionStorage.getItem(STORAGE_KEYS.REGISTER_PREFILL_EMAIL);
        if (!prefill) return;
        sessionStorage.removeItem(STORAGE_KEYS.REGISTER_PREFILL_EMAIL);
        setFormData((prev) => ({ ...prev, email: prefill }));
    }, []);

    const handleChange = (field: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData((prev) => ({ ...prev, [field]: e.target.value }));
        setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
        setError("");
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Cùng luật và câu lỗi tiếng Việt với trang /register/form (G-02).
        const errors = validateRegisterForm(formData);
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        try {
            // Q8-PG-01: email luôn cắt khoảng trắng + chữ thường, trang OTP hiện đúng bản đó.
            const email = normalizeEmail(formData.email);
            await registerRequest.mutateAsync({
                email,
                password: formData.password,
                confirm_password: formData.confirmPassword,
                user_name: formData.username,
                full_name: `${formData.lastName} ${formData.firstName}`.trim(),
            });
            sessionStorage.setItem(STORAGE_KEYS.REGISTER_EMAIL, email);
            onNext(email);
        } catch (err) {
            // Lỗi từ backend (email trùng, 429...) đã hiện trên form; chỉ log lỗi bất ngờ (Q6-PG-19).
            if (!(err instanceof ApiError)) console.error("Failed to request OTP:", err);
            // Lý do thật (email trùng, rate-limit...) như trang /register/form; toast mặc định đã tắt ở hook (G-08).
            // Q8-PG-02/07: tên đăng nhập trùng và lỗi theo ô hiện ngay dưới ô nhập, như trang /register/form.
            const mapped = mapRegisterServerError(err, (e) => authErrorMessage(e, "Đăng ký thất bại. Vui lòng thử lại."));
            setFieldErrors(mapped.fieldErrors);
            setError(mapped.formError);
        }
    };

    return (
        <>
            <h1 className="mb-1 text-center text-xl font-semibold text-foreground">
                Đăng ký tài khoản
            </h1>
            <p className="mb-6 text-center text-sm text-muted-foreground">Điền thông tin của bạn</p>

            <form method="post" onSubmit={handleSubmit} className="space-y-4" noValidate>
                <Input
                    label="Tên đăng nhập"
                    placeholder="username"
                    name="username"
                    autoComplete="username"
                    value={formData.username}
                    onChange={handleChange("username")}
                    error={fieldErrors.username}
                    className="h-12"
                    required
                />
                <div className="grid grid-cols-2 gap-3">
                    <Input
                        label="Họ"
                        placeholder="Nguyễn"
                        name="family-name"
                        autoComplete="family-name"
                        value={formData.lastName}
                        onChange={handleChange("lastName")}
                    error={fieldErrors.lastName}
                        className="h-12"
                        required
                    />
                    <Input
                        label="Tên"
                        placeholder="Văn A"
                        name="given-name"
                        autoComplete="given-name"
                        value={formData.firstName}
                        onChange={handleChange("firstName")}
                    error={fieldErrors.firstName}
                        className="h-12"
                        required
                    />
                </div>
                <Input
                    type="email"
                    label="Email"
                    placeholder="example@email.com"
                    name="email"
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleChange("email")}
                    error={fieldErrors.email}
                    className="h-12"
                    required
                />
                <Input
                    type="password"
                    label="Mật khẩu"
                    placeholder="Tạo mật khẩu"
                    name="password"
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={handleChange("password")}
                    error={fieldErrors.password}
                    className="h-12"
                    required
                />
                {/* N-01 (QA4 261123): luật mật khẩu hiện ngay khi gõ, như trang /register/form. */}
                <PasswordChecklist password={formData.password} />
                <Input
                    type="password"
                    label="Xác nhận mật khẩu"
                    placeholder="Nhập lại mật khẩu"
                    name="confirm-password"
                    autoComplete="new-password"
                    value={formData.confirmPassword}
                    onChange={handleChange("confirmPassword")}
                    error={fieldErrors.confirmPassword}
                    className="h-12"
                    required
                />

                {error && <p className="text-sm text-red-500">{error}</p>}

                <Button type="submit" className="h-12 w-full" disabled={registerRequest.isPending}>
                    {registerRequest.isPending ? "Đang gửi mã..." : "Tiếp tục"}
                </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
                Bạn đã có tài khoản?{" "}
                <button type="button" onClick={onSwitchToLogin} className="font-medium text-primary hover:underline">
                    Đăng nhập
                </button>
            </p>
        </>
    );
}

// ─── REGISTER OTP VIEW ──────────────────────────────────────────────────────

function RegisterOtpView({
    email,
    onSuccess,
    onExpired,
}: {
    email: string;
    onSuccess: () => void;
    onExpired: () => void;
}) {
    const register = useRegister();
    const [errorMessage, setErrorMessage] = useState("");
    // Đổi key để remount OtpInput, xoá 6 ô cũ sau khi OTP sai (như trang /otp).
    const [otpResetKey, setOtpResetKey] = useState(0);

    const handleComplete = async (otpCode: string) => {
        setErrorMessage("");
        const storedEmail = email || sessionStorage.getItem(STORAGE_KEYS.REGISTER_EMAIL);
        if (!storedEmail) return;

        try {
            await register.mutateAsync({ email: storedEmail, otp: otpCode });
            sessionStorage.removeItem(STORAGE_KEYS.REGISTER_EMAIL);
            onSuccess();
        } catch (error) {
            // Q6-PG-02: đăng ký đang chờ đã hết hạn (410): quay lại form với email điền sẵn, như trang /otp.
            if (isRegistrationExpiredError(error)) {
                sessionStorage.removeItem(STORAGE_KEYS.REGISTER_EMAIL);
                sessionStorage.setItem(STORAGE_KEYS.REGISTER_PREFILL_EMAIL, storedEmail);
                toast.error(REGISTRATION_EXPIRED_MESSAGE);
                onExpired();
                return;
            }
            // Hiện lỗi cụ thể ngay dưới ô OTP; toast mặc định đã tắt ở useRegister (G-08).
            setErrorMessage(
                translateOtpErrorMessage(
                    authErrorMessage(error, "Mã OTP không đúng hoặc đã hết hạn, vui lòng thử lại"),
                ),
            );
            setOtpResetKey((k) => k + 1);
        }
    };

    return (
        <div className="flex flex-col items-center py-4">
            <AuthIconHeader
                icon={<MailIcon size={32} className="text-primary" />}
                title="Xác thực OTP"
                description={`Nhập mã 6 chữ số đã được gửi đến ${email}`}
                className="mb-8"
            />
            <OtpInput key={otpResetKey} onComplete={handleComplete} countdown={90} />
            {errorMessage && (
                <p className="mt-4 text-sm font-medium text-red-500" role="alert">
                    {errorMessage}
                </p>
            )}
            {register.isPending && (
                <p className="mt-4 text-sm text-muted-foreground">Đang xử lý...</p>
            )}
        </div>
    );
}

// ─── REGISTER SUCCESS VIEW ──────────────────────────────────────────────────

function RegisterSuccessView({ onLogin, onClose }: { onLogin: () => void; onClose: () => void }) {
    return (
        <div className="flex flex-col items-center py-8">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-950">
                <svg className="w-8 h-8 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
            </div>
            <h1 className="mb-1 text-xl font-semibold text-foreground">Đăng ký thành công!</h1>
            <p className="mb-6 text-center text-sm text-muted-foreground">
                Tài khoản của bạn đã được tạo. Hãy đăng nhập để bắt đầu.
            </p>
            <Button onClick={onLogin} className="h-12 w-full">
                Đăng nhập ngay
            </Button>
        </div>
    );
}
