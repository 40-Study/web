import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { Label } from "./label";
import { fieldBaseClassName, fieldInvalidClassName } from "./field-styles";
import { focusRingClassName } from "./field-styles";

export interface InputProps
    extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    helperText?: string;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
    ({ className, type, label, error, helperText, id, "aria-describedby": ariaDescribedBy, ...props }, ref) => {
        const generatedId = React.useId();
        const inputId = id || generatedId;
        const errorId = `${inputId}-error`;
        const helperId = `${inputId}-helper`;
        // Ô mật khẩu tự có nút hiện/ẩn để mọi form dùng chung một hành vi.
        const isPassword = type === "password";
        const [isPasswordVisible, setIsPasswordVisible] = React.useState(false);

        // Build aria-describedby from error, helper, and any passed value
        const describedByIds = [
            error ? errorId : null,
            helperText && !error ? helperId : null,
            ariaDescribedBy,
        ].filter(Boolean).join(" ") || undefined;

        return (
            <div className="w-full">
                {label && (
                    <Label htmlFor={inputId} className="mb-2 block leading-normal text-foreground">
                        {label}
                    </Label>
                )}
                {/*
                  * Wrapper `relative` CHỈ dành cho ô mật khẩu (định vị nút con mắt). Với ô thường, một
                  * wrapper `relative` mới sẽ vẽ ĐÈ LÊN icon `absolute` đứng trước <Input> ở nơi gọi
                  * (search, "@"...) và nền ô che mất icon (QA3 Q6 / G-01).
                  */}
                <div className={isPassword ? "relative" : undefined}>
                    <input
                        type={isPassword && isPasswordVisible ? "text" : type}
                        id={inputId}
                        // UX-C-15: chữ 16px dưới 640px vì iOS Safari tự phóng to trang khi focus ô có chữ < 16px.
                        className={cn(
                            "flex h-10 w-full rounded-lg px-4 py-2 text-base sm:text-sm file:border-0 file:bg-transparent file:text-sm file:font-medium",
                            fieldBaseClassName,
                            error && fieldInvalidClassName,
                            isPassword && "pr-11",
                            className
                        )}
                        ref={ref}
                        aria-invalid={error ? "true" : undefined}
                        aria-describedby={describedByIds}
                        {...props}
                    />
                    {isPassword && (
                        <button
                            type="button"
                            onClick={() => setIsPasswordVisible((visible) => !visible)}
                            disabled={props.disabled}
                            aria-label={isPasswordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                            aria-pressed={isPasswordVisible}
                            aria-controls={inputId}
                            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isPasswordVisible ? (
                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                        </button>
                    )}
                </div>
                {error && (
                    <p
                        id={errorId}
                        className="mt-1 text-sm text-destructive"
                        role="alert"
                        aria-live="polite"
                    >
                        {error}
                    </p>
                )}
                {helperText && !error && (
                    <p
                        id={helperId}
                        className="mt-1 text-sm text-muted-foreground"
                    >
                        {helperText}
                    </p>
                )}
            </div>
        );
    }
);
Input.displayName = "Input";

export { Input };
