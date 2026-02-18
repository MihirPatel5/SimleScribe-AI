import * as React from "react"
import { cn } from "@/lib/utils/cn"

interface ScrollAreaProps extends React.HTMLAttributes<HTMLDivElement> {
    children: React.ReactNode
}

const ScrollArea = React.forwardRef<HTMLDivElement, ScrollAreaProps>(
    ({ className, children, ...props }, ref) => (
        <div
            ref={ref}
            className={cn("relative overflow-hidden", className)}
            {...props}
        >
            <div className="h-full w-full overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800 scrollbar-track-transparent">
                {children}
            </div>
        </div>
    )
)
ScrollArea.displayName = "ScrollArea"

export { ScrollArea }
