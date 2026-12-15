/** Host de overlay de web component (`ion-modal`, `ds-popover`, `x-bottom-sheet`): o tipo vem do sufixo. Mesmo padrão no CLI e no runtime. */
export const OVERLAY_HOST_TAG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*-(modal|popover|action-sheet|alert|bottom-sheet|sheet|dialog|drawer)$/;

/** Componente de título de design system (`ds-heading`) que nomeia o overlay; `*-title` fica de fora (`ion-card-title` é conteúdo). */
export const OVERLAY_HEADING_TAG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*-heading$/;
