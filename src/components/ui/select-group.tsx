"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Nhóm mục trong Select tự viết (role="group" có tên từ SelectLabel). SelectItem vẫn là `[role="option"]`
 * nên điều hướng bàn phím trong use-select-listbox.ts không đổi.
 */
const GroupContext = React.createContext<string | undefined>(undefined);

function SelectGroup({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const labelId = React.useId();
  return (
    <GroupContext.Provider value={labelId}>
      <div {...props} role="group" aria-labelledby={labelId} className={cn("py-1", className)}>
        {children}
      </div>
    </GroupContext.Provider>
  );
}

function SelectLabel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const labelId = React.useContext(GroupContext);
  return (
    <div
      {...props}
      id={labelId}
      className={cn("px-2 py-1 text-xs font-semibold text-muted-foreground", className)}
    />
  );
}

export { SelectGroup, SelectLabel };
