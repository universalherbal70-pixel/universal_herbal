"use client";

import { useId, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { usePopoverScroll } from "@/lib/popover-scroll";
import type { TaskPriority, TaskType } from "@herbal/types";
import { taskPriorities, taskTypes } from "@/lib/tasks";

type PickerProps<T extends string> = {
  value: T; disabled: boolean; onChange: (value: T) => void;
};

const priorityDots: Record<TaskPriority, string> = {
  none: "bg-[#eaeaea]", low: "bg-[#00853f]", medium: "bg-[#ffbe31]", high: "bg-[#b40021]",
};

export function TaskPriorityPicker(props: PickerProps<TaskPriority>) {
  return <TaskPicker {...props} label="Priority" labels={taskPriorities} dots={priorityDots} />;
}

export function TaskTypePicker(props: PickerProps<TaskType>) {
  return <TaskPicker {...props} label="Task Type" labels={taskTypes} />;
}

function TaskPicker<T extends string>({ value, disabled, onChange, label, labels, dots }: PickerProps<T> & {
  label: string; labels: Record<T, string>; dots?: Record<T, string>;
}) {
  const options = Object.keys(labels) as T[];
  const optionLabel = (key: T) => <span className="inline-flex items-center gap-4">
    {dots && <span aria-hidden="true" className={"size-3 shrink-0 rounded-full " + dots[key]} />}
    {labels[key]}
  </span>;
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  function position(node: HTMLElement) {
    const box = button.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(252, window.innerWidth - 24);
    const left = Math.max(12, Math.min(box.left - 8, window.innerWidth - width - 12));
    const above = window.innerHeight - box.bottom < 54 + options.length * 50 && box.top > window.innerHeight - box.bottom;
    const style = node.style;
    style.left = left + "px";
    style.top = above ? "auto" : box.bottom + 20 + "px";
    style.bottom = above ? window.innerHeight - box.top + 20 + "px" : "auto";
    style.setProperty("--arrow", Math.max(24, Math.min(width - 24, box.left + box.width / 2 - left)) + "px");
    style.setProperty("--room", Math.max(80, (above ? box.top : window.innerHeight - box.bottom) - 36) + "px");
    node.dataset.side = above ? "above" : "below";
  }
  usePopoverScroll(panel, button, position);

  return <>
    <button ref={button} type="button" popoverTarget={id} disabled={disabled}
      aria-label={label + ": " + labels[value]} className="inline-flex items-center gap-1 py-1 font-semibold disabled:opacity-60">
      {optionLabel(value)}<ChevronDown className="size-4" />
    </button>
    <div id={id} ref={panel} popover="auto" role="group" aria-label={"Choose " + label.toLowerCase()}
      className="fixed inset-auto m-0 w-[min(252px,calc(100vw-24px))] overflow-visible rounded-[20px] border border-line bg-surface text-ink shadow-xl"
      onBeforeToggle={event => {
        if (event.newState !== "open") return;
        position(event.currentTarget);
        requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus());
      }}
      onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const options = Array.from(event.currentTarget.querySelectorAll("button"));
        const index = options.indexOf(event.target as HTMLButtonElement);
        options[(index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length].focus();
      }}>
      <span aria-hidden="true" className="absolute left-[var(--arrow)] size-6 -translate-x-1/2 rotate-45 border-line bg-surface [[data-side=above]>&]:-bottom-3 [[data-side=above]>&]:border-r [[data-side=above]>&]:border-b [[data-side=below]>&]:-top-3 [[data-side=below]>&]:border-l [[data-side=below]>&]:border-t"/>
      <div className="relative max-h-[var(--room)] overflow-y-auto rounded-[20px] bg-surface py-2.5">
        {options.map(type => (
          <button key={type} type="button" aria-pressed={value === type}
            className="block h-[50px] w-full px-6 text-left text-base hover:bg-neutral-100 focus-visible:bg-neutral-100 aria-pressed:bg-neutral-100"
            onClick={() => {
              panel.current?.hidePopover();
              button.current?.focus();
              if (type !== value) onChange(type);
            }}>
            {optionLabel(type)}
          </button>
        ))}
      </div>
    </div>
  </>;
}
