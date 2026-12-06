import { Link, matchPath, NavLink, useLocation } from "react-router";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@mosaico-crm/ui";
import { LogoIcone } from "./logo";
import type { GrupoMenu } from "./navegacao";

/** Sidebar recolhível (só ícones); no celular o mesmo conteúdo abre num Sheet. */
export function BarraLateral({ grupos }: { grupos: readonly GrupoMenu[] }) {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon" aria-label="Barra lateral">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="CRM Operação">
              <Link to="/inicio" aria-label="CRM Operação, ir para o início">
                <LogoIcone className="size-8 shrink-0 rounded-md" />
                <span className="text-sm font-semibold">CRM Operação</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Menu principal" className="flex flex-col">
          {grupos.map((grupo) => (
            <SidebarGroup key={grupo.titulo}>
              <SidebarGroupLabel>{grupo.titulo}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {grupo.itens.map((item) => {
                    const Icone = item.icone;
                    return (
                      <SidebarMenuItem key={item.caminho}>
                        <SidebarMenuButton
                          asChild
                          tooltip={item.rotulo}
                          isActive={matchPath({ path: item.caminho, end: false }, pathname) !== null}
                          className="data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground"
                        >
                          {/* O NavLink põe aria-current="page" sozinho no item ativo. */}
                          <NavLink to={item.caminho} aria-label={item.rotulo} onClick={() => isMobile && setOpenMobile(false)}>
                            <Icone aria-hidden="true" />
                            <span>{item.rotulo}</span>
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
