export type DesignBlock = {text: string} & (
    {kind: "heading" | "text" | "clock" | "date" | "divider"} |
    {kind: "link", url: string} |
    {kind: "progress" | "counter", value?: number}
);

export interface WidgetDesign {
    title: string;
    tone: "theme" | "sage" | "ocean" | "plum" | "sunset";
    align: "start" | "center";
    blocks: DesignBlock[];
}

/** The dashboard owns the title, card surface, storage and lifetime. */
export interface WidgetContext<T = unknown> {
    readonly root: HTMLElement;
    readonly signal: AbortSignal;
    readonly locale: string;
    readonly initialDate?: Date;
    readonly id: string;
    readonly entries: readonly (readonly string[])[] | undefined;
    readonly design: WidgetDesign | undefined;
    readonly markup: Tile["markup"];
    readonly javascript: string | undefined;
    read(): T | null;
    write(value: T): boolean;
}
export interface WidgetModule<T = unknown> {
    mount(context: WidgetContext<T>): void | Promise<void>;
}
export interface Tile {
    type: string;
    title?: string;
    hidden?: boolean;
    entries?: string[][];
    design?: WidgetDesign;
    markup?: {html: string; css: string};
    width: 1 | 2 | 3 | 4;
    height: 1 | 2 | 3;
    opacity: number;
    blur: number;
    radius: number;
}
export interface LayoutPack {
    format: "mynt-layout";
    version: 1;
    name: string;
    tiles: Tile[];
    search: boolean;
    engines?: boolean;
    shortcuts: boolean;
    gap: number;
    font: "default" | "system" | "serif" | "mono";
}
export interface Board extends LayoutPack {
    id: string;
    originals?: boolean;
    tiles: (Tile & {id: string; localScript?: string})[];
}
export interface DashboardState {
    active: string | null;
    boards: Board[];
    library: LayoutPack[];
    libraryScripts?: string[][];
}
export interface Definition {
    type: string;
    group: string;
    name: string;
    description: string;
    icon: string;
    access: string;
    height: Tile["height"];
    load(): Promise<WidgetModule>;
}
