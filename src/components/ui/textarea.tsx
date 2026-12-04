import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "./label";
import { fieldBaseClassName, fieldInvalidClassName } from "./field-styles";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, id, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <Label htmlFor={textareaId} className="mb-2 block leading-normal text-foreground">
            {label}
          </Label>
        )}
        <textarea
          id={textareaId}
          className={cn(
            "flex min-h-[80px] w-full resize-none rounded-lg px-3 py-2 text-base sm:text-sm",
            fieldBaseClassName,
            error && fieldInvalidClassName,
            className
          )}
          ref={ref}
          {...props}
        />
        {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
        {helperText && !error && (
          <p className="mt-1 text-sm text-muted-foreground">{helperText}</p>
        )}
      </div>
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
