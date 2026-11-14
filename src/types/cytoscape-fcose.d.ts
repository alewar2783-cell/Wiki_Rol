// `cytoscape-fcose` no trae tipos: solo se necesita el registro del layout en Cytoscape.
declare module "cytoscape-fcose" {
  import type cytoscape from "cytoscape";

  const fcose: cytoscape.Ext;
  export default fcose;
}
