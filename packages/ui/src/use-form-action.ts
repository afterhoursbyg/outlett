"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useTransition, type FormEvent } from "react";

import { notify } from "@ui/toast";

type ResultState = { ok: boolean; message: string; at: number };

/**
 * Set by a panel or menu that holds a form (e.g. FormPanel): every form inside
 * calls it after a successful save, so the panel closes itself.
 */
export const CloseOnSave = createContext<(() => void) | null>(null);

/**
 * Like useActionState, but keeps what the user typed when the server rejects
 * the submission. React resets a <form action> after every submission, which
 * wipes the fields on a validation error; submitting through onSubmit avoids
 * that. Use `formKey` as the form's key so it clears only after a success.
 *
 * Every successful save shows its message as a toast and closes the panel the
 * form sits in. Errors stay next to the form so they can be fixed in place.
 */
export function useFormAction<S extends ResultState>(action: (state: S, formData: FormData) => Promise<S>, initial: S) {
  const [state, dispatch, pending] = useActionState<S, FormData>(async (previous, formData) => {
    try {
      return await action(previous, formData);
    } catch (error) {
      return { ...previous, ok: false, message: error instanceof Error ? error.message : "Could not save. Try again.", at: Date.now() };
    }
  }, initial as Awaited<S>);
  const [, startTransition] = useTransition();
  const close = useContext(CloseOnSave);
  const announced = useRef(initial.at);

  useEffect(() => {
    if (!state.ok || !state.at || state.at === announced.current) return;
    announced.current = state.at;
    notify(state.message || "Saved.");
    close?.();
  }, [state.ok, state.at, state.message, close]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return { state, pending, onSubmit, formKey: state.ok ? state.at : 0 };
}
