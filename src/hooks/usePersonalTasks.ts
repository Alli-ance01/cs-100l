"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export const DONE_TASKS_KEY = "cs100l_done_tasks_v1";
const PERSONAL_TODOS_KEY = "csdesk_personal_todos_v1";
const SYNC_EVENT = "csdesk:personal-tasks-updated";

export interface PersonalTodoItem {
  id: string;
  title: string;
  courseCode?: string;
  dueDate?: string;
  done: boolean;
  createdAt: string;
}

function readJsonArray<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function usePersonalTasks() {
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const [personalTodos, setPersonalTodos] = useState<PersonalTodoItem[]>([]);

  const reload = useCallback(() => {
    setDoneIds(readJsonArray<string>(DONE_TASKS_KEY));
    setPersonalTodos(readJsonArray<PersonalTodoItem>(PERSONAL_TODOS_KEY));
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) reload();
    });

    const onSync = () => reload();
    window.addEventListener(SYNC_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      active = false;
      window.removeEventListener(SYNC_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [reload]);

  const toggleClassTaskDone = useCallback((id: string): boolean => {
    const current = readJsonArray<string>(DONE_TASKS_KEY);
    const wasDone = current.includes(id);
    const next = wasDone ? current.filter((x) => x !== id) : [...current, id];
    setDoneIds(next);
    try {
      window.localStorage.setItem(DONE_TASKS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SYNC_EVENT));
    } catch {
      // ignore storage errors
    }
    return !wasDone;
  }, []);

  const addPersonalTodo = useCallback(
    (input: { title: string; courseCode?: string; dueDate?: string }) => {
      const cleanTitle = input.title.trim();
      if (!cleanTitle) return;
      const item: PersonalTodoItem = {
        id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: cleanTitle,
        ...(input.courseCode?.trim() ? { courseCode: input.courseCode.trim() } : {}),
        ...(input.dueDate?.trim() ? { dueDate: input.dueDate.trim() } : {}),
        done: false,
        createdAt: new Date().toISOString(),
      };
      const current = readJsonArray<PersonalTodoItem>(PERSONAL_TODOS_KEY);
      const next = [item, ...current];
      setPersonalTodos(next);
      try {
        window.localStorage.setItem(PERSONAL_TODOS_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event(SYNC_EVENT));
      } catch {
        // ignore storage errors
      }
    },
    []
  );

  const togglePersonalTodo = useCallback((id: string): boolean => {
    const current = readJsonArray<PersonalTodoItem>(PERSONAL_TODOS_KEY);
    let nowDone = false;
    const next = current.map((item) => {
      if (item.id !== id) return item;
      nowDone = !item.done;
      return { ...item, done: nowDone };
    });
    setPersonalTodos(next);
    try {
      window.localStorage.setItem(PERSONAL_TODOS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SYNC_EVENT));
    } catch {
      // ignore storage errors
    }
    return nowDone;
  }, []);

  const removePersonalTodo = useCallback((id: string) => {
    const current = readJsonArray<PersonalTodoItem>(PERSONAL_TODOS_KEY);
    const next = current.filter((item) => item.id !== id);
    setPersonalTodos(next);
    try {
      window.localStorage.setItem(PERSONAL_TODOS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SYNC_EVENT));
    } catch {
      // ignore storage errors
    }
  }, []);

  const doneSet = useMemo(() => new Set(doneIds), [doneIds]);
  const openPersonalCount = useMemo(
    () => personalTodos.filter((t) => !t.done).length,
    [personalTodos]
  );

  return {
    doneIds,
    doneSet,
    personalTodos,
    openPersonalCount,
    toggleClassTaskDone,
    addPersonalTodo,
    togglePersonalTodo,
    removePersonalTodo,
  };
}
