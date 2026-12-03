"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

/** Tab đang chọn và hàm chọn tab: TabsTrigger dùng để xử lý click (xem TabsTrigger). */
const TabsStateContext = React.createContext<{ active?: string; select?: (value: string) => void }>({});

type TabsProps = React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>;

const Tabs = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Root>, TabsProps>(
  ({ className, value, onValueChange, defaultValue, ...props }, ref) => {
    // Cho phép dùng không kiểm soát (defaultValue) lẫn kiểm soát (value): ghi nhớ tab đang chọn để TabsTrigger so sánh.
    const [internal, setInternal] = React.useState(defaultValue);
    const active = value ?? internal;
    const select = (next: string) => {
      setInternal(next);
      onValueChange?.(next);
    };
    return (
      <TabsStateContext.Provider value={{ active, select }}>
        <TabsPrimitive.Root
          ref={ref}
          className={cn("w-full", className)}
          value={value}
          defaultValue={defaultValue}
          onValueChange={select}
          {...props}
        />
      </TabsStateContext.Provider>
    );
  }
);
Tabs.displayName = TabsPrimitive.Root.displayName;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-10 items-center justify-center rounded-full bg-muted p-1 text-muted-foreground",
      className
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, value, onClick, ...props }, ref) => {
  const { active, select } = React.useContext(TabsStateContext);
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      value={value}
      // Radix chọn tab ở mousedown/focus, không phải click. Thêm đường click (chỉ khi tab chưa được chọn) để
      // kích hoạt bằng click tổng hợp (Enter/Space trên trình đọc màn hình, test fireEvent.click) vẫn đổi tab.
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && active !== value) select?.(value);
      }}
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 hover:bg-background/50 hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs",
        className
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
