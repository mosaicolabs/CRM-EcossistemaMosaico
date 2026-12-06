export { cn, focoVisivel } from "./lib/cn";
export { Botao, botaoVariantes, type BotaoProps } from "./componentes/botao";
export { BadgeEtapa, type BadgeEtapaProps } from "./componentes/badge-etapa";
export {
  CampoSelecao,
  CampoTexto,
  type CampoSelecaoProps,
  type CampoTextoProps,
  type OpcaoSelecao,
} from "./componentes/campo";
export { CampoFiltro, type CampoFiltroProps } from "./componentes/campo-filtro";
export { EstadoCarregando, type EstadoCarregandoProps } from "./componentes/estado-carregando";
export { EstadoErro, type EstadoErroProps } from "./componentes/estado-erro";
export { EstadoVazio, type EstadoVazioProps } from "./componentes/estado-vazio";
export { Icone, type IconeProps } from "./componentes/icone";
export { PainelLateral, type PainelLateralProps } from "./componentes/painel-lateral";
export {
  Tabela,
  TabelaCabecalho,
  TabelaCabecalhoCelula,
  TabelaCelula,
  TabelaCorpo,
  TabelaLegenda,
  TabelaLinha,
} from "./componentes/tabela";

/* Primitivos shadcn/ui (Radix) com tokens Mosaico — nomes originais (plano 004, D4). */
export { Button, buttonVariants, type ButtonProps } from "./componentes/ui/button";
export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./componentes/ui/sheet";
export { Alert, AlertDescription, AlertTitle } from "./componentes/ui/alert";
export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./componentes/ui/alert-dialog";
export { Toaster, avisar, toast, DURACAO_AVISO } from "./componentes/ui/sonner";
export { Input } from "./componentes/ui/input";
export { Label } from "./componentes/ui/label";
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./componentes/ui/select";
export { Textarea } from "./componentes/ui/textarea";
export { Checkbox } from "./componentes/ui/checkbox";
export { Badge, badgeVariants } from "./componentes/ui/badge";
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./componentes/ui/card";
export {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "./componentes/ui/avatar";
export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants } from "./componentes/ui/tabs";
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./componentes/ui/dropdown-menu";
export {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./componentes/ui/popover";
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./componentes/ui/tooltip";
export { Separator } from "./componentes/ui/separator";
export { Skeleton } from "./componentes/ui/skeleton";
export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./componentes/ui/table";
export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "./componentes/ui/sidebar";
export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./componentes/ui/breadcrumb";
export { useIsMobile } from "./hooks/use-mobile";
