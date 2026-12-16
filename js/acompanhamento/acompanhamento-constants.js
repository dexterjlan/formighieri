const FOLLOW_UP_ENTITY_TYPE = {
    FREE_TEXT: 'free_text',
    ORDER_REQUEST: 'order_request',
    PART_REQUEST: 'part_request',
    PURCHASE: 'purchase',
    REVISION: 'revision',
    THIRD_PARTY_PROJECT: 'third_party_project',
    MEASUREMENT: 'measurement',
    PRELIMINARY_DESIGN_CONFERENCE: 'preliminary_design_conference',
    EXTERNAL_ASSEMBLY_INSPECTION: 'external_assembly_inspection',
    DETAILING: 'detailing',
    COMMERCIAL_APPROVAL: 'commercial_approval'
};

const FOLLOW_UP_ENTITY_LABEL = {
    [FOLLOW_UP_ENTITY_TYPE.FREE_TEXT]: 'Nota livre',
    [FOLLOW_UP_ENTITY_TYPE.ORDER_REQUEST]: 'Requisição',
    [FOLLOW_UP_ENTITY_TYPE.PART_REQUEST]: 'Requisição de peça',
    [FOLLOW_UP_ENTITY_TYPE.PURCHASE]: 'Compra',
    [FOLLOW_UP_ENTITY_TYPE.REVISION]: 'Revisão',
    [FOLLOW_UP_ENTITY_TYPE.THIRD_PARTY_PROJECT]: 'Projeto terceiro',
    [FOLLOW_UP_ENTITY_TYPE.MEASUREMENT]: 'Medição / vistoria',
    [FOLLOW_UP_ENTITY_TYPE.PRELIMINARY_DESIGN_CONFERENCE]: 'Conferência de anteprojeto',
    [FOLLOW_UP_ENTITY_TYPE.EXTERNAL_ASSEMBLY_INSPECTION]: 'Vistoria montagem externa',
    [FOLLOW_UP_ENTITY_TYPE.DETAILING]: 'Detalhamento',
    [FOLLOW_UP_ENTITY_TYPE.COMMERCIAL_APPROVAL]: 'Projeto'
};

window.FOLLOW_UP_ENTITY_TYPE = FOLLOW_UP_ENTITY_TYPE;
window.FOLLOW_UP_ENTITY_LABEL = FOLLOW_UP_ENTITY_LABEL;