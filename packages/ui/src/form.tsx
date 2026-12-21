import { useRef, type ComponentPropsWithoutRef, type FormEvent } from "react";
import { useForm, type FieldErrors } from "react-hook-form";
import { FormErrors } from "@ui/form-field";

type Values = Record<string, unknown>;

type FormProps = Omit<ComponentPropsWithoutRef<"form">, "action" | "method" | "noValidate" | "onSubmit" | "onSubmitCapture"> & {
  onSubmit: (data: FormData) => void | Promise<void>;
  validate?: (data: FormData) => Record<string, string | undefined>;
};

function isField(element: Element) {
  return element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement;
}

/** Submit through React Hook Form while preserving repeated fields and files in FormData. */
export function Form({ onSubmit, onReset, onChange, validate, children, ...props }: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const submittedData = useRef<FormData | null>(null);
  const submitting = useRef(false);
  const { handleSubmit, trigger, reset, setError, formState: { errors } } = useForm<Values>({
    shouldFocusError: false,
    resolver: () => {
      const element = form.current;
      if (!element) return { values: {}, errors: {} };
      const data = submittedData.current ?? new FormData(element);
      const customErrors = validate?.(data);
      const errors: FieldErrors<Values> = {};

      for (const field of element.elements) {
        if (!isField(field) || !field.willValidate) continue;
        const key = field.dataset.validationField;
        if (!key) continue;
        const message = field.validity.valid
          ? customErrors?.[field.name]
          : (field.validity.patternMismatch && field.dataset.patternError) || field.validationMessage;
        if (message) errors[key] = { type: "validate", message };
      }

      return { values: {}, errors };
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    if (event.target !== event.currentTarget || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    if (submitting.current) return;

    const element = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(element, submitter);
    submitting.current = true;
    submittedData.current = data;

    void handleSubmit(
      () => {
        submittedData.current = null;
        return onSubmit(data);
      },
      (invalid) => {
        for (const field of element.elements) {
          if (!isField(field)) continue;
          const key = field.dataset.validationField;
          if (key && invalid[key]) {
            field.focus();
            break;
          }
        }
      },
    )(event).catch((error: unknown) => {
      setError("root.submit", { message: error instanceof Error ? error.message : "Could not submit the form. Try again." });
    }).finally(() => {
      submitting.current = false;
      submittedData.current = null;
    });
  }

  return (
    <FormErrors.Provider value={{ ...errors }}>
      <form
        {...props}
        ref={form}
        noValidate
        onSubmit={submit}
        onChange={(event) => {
          onChange?.(event);
          const field = event.target;
          if (!(field instanceof Element) || !isField(field) || field.form !== event.currentTarget) return;
          const key = field.dataset.validationField;
          if (validate && Object.keys(errors).length) void trigger();
          else if (key && errors[key]) void trigger(key);
        }}
        onReset={(event) => {
          onReset?.(event);
          if (event.target === event.currentTarget && !event.defaultPrevented) reset();
        }}
      >
        {children}
        {errors.root?.submit?.message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{errors.root.submit.message}</p>}
      </form>
    </FormErrors.Provider>
  );
}
