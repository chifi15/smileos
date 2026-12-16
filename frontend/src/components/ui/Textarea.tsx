import { TextareaHTMLAttributes, forwardRef, useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  /** Crece en vertical según el contenido (hasta maxAutoHeight px). */
  autoGrow?: boolean;
  maxAutoHeight?: number;
}

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className, id, autoGrow, maxAutoHeight = 480, ...props }, ref) => {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    const setRefs = useCallback((el: HTMLTextAreaElement | null) => {
      innerRef.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    }, [ref]);
    useEffect(() => {
      const el = innerRef.current;
      if (!autoGrow || !el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, maxAutoHeight)}px`;
      el.style.overflowY = el.scrollHeight > maxAutoHeight ? "auto" : "hidden";
    }, [autoGrow, maxAutoHeight, props.value]);
    const inputId = id ?? label?.toLowerCase().replace(/\s/g, "-");

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-sm font-medium text-slate-700 dark:text-gray-300">
            {label}
          </label>
        )}
        <textarea
          ref={setRefs}
          id={inputId}
          className={cn(
            "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900",
            "placeholder:text-slate-400 transition-colors resize-none",
            "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent",
            "disabled:bg-slate-50 disabled:text-slate-500",
            "dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-500",
            "dark:disabled:bg-gray-800 dark:disabled:text-gray-500",
            error && "border-red-400 focus:ring-red-500",
            className
          )}
          {...props}
        />
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
export default Textarea;
