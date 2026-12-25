import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const GAMING_TAB_ID = 4
export const GAMING_TAB_TITLE = 'Gaming'

export const GAMING_ENTRY = {
  notifications: 'gaming.notifications',
  volume: 'gaming.volume',
  notifyConstruction: 'gaming.notify-construction',
  notifyExpedition: 'gaming.notify-expedition',
  notifyExpeditionValue: 'gaming.notify-expedition-value',
  notifyRepair: 'gaming.notify-repair',
  notifyMorale: 'gaming.notify-morale',
  notifyMoraleValue: 'gaming.notify-morale-value',
  notifyBattleEnd: 'gaming.notify-battle-end',
  notifyBattleEndBackground: 'gaming.notify-battle-end-background',
  notifyBattleEndMuted: 'gaming.notify-battle-end-muted',
  notifyOthers: 'gaming.notify-others',
  shipSlotCheck: 'gaming.ship-slot-check',
  shipSlotThreshold: 'gaming.ship-slot-threshold',
  itemSlotCheck: 'gaming.item-slot-check',
  itemSlotThreshold: 'gaming.item-slot-threshold',
  eventSortieCheck: 'gaming.event-sortie-check',
  expeditionResupplyCheck: 'gaming.expedition-resupply-check',
  unusedEquipmentCheck: 'gaming.unused-equipment-check',
  unusedEquipmentIgnoreUnlocked: 'gaming.unused-equipment-ignore-unlocked',
} as const

export const SLOT_CHECK_DEFAULTS = {
  ship: 4,
  item: 10,
} as const

export const createGamingSchema = (): SettingsTabSchema => ({
  id: GAMING_TAB_ID,
  title: GAMING_TAB_TITLE,
  sections: [
    {
      id: 'gaming.notification',
      title: 'Notification',
      entries: [
        {
          id: GAMING_ENTRY.notifications,
          label: 'Enable notification',
          compare: 'poi.notify.enabled',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.volume,
          label: 'Volume',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.volume',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyConstruction,
          label: 'Construction',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.construction.enabled',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyExpedition,
          label: 'Expedition',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.expedition.enabled',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyExpeditionValue,
          label: 'Notify when expedition returns in',
          blockedBy: (c) => {
            if (!(c.poi?.notify?.enabled ?? true)) return GAMING_ENTRY.notifications
            if (!(c.poi?.notify?.expedition?.enabled ?? true)) return GAMING_ENTRY.notifyExpedition
            return undefined
          },
          compare: 'poi.notify.expedition.value',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyRepair,
          label: 'Repair',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.repair.enabled',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyMorale,
          label: 'Morale',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.morale.enabled',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyMoraleValue,
          label: 'Notify when morale is greater than',
          blockedBy: (c) => {
            if (!(c.poi?.notify?.enabled ?? true)) return GAMING_ENTRY.notifications
            if (!(c.poi?.notify?.morale?.enabled ?? true)) return GAMING_ENTRY.notifyMorale
            return undefined
          },
          compare: 'poi.notify.morale.value',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyBattleEnd,
          label: 'Battleend',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.battleEnd.enabled',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyBattleEndBackground,
          label: 'Notify only when not focused',
          // Matches the existing control: depends only on battleEnd.enabled, not the master switch.
          blockedBy: (c) =>
            (c.poi?.notify?.battleEnd?.enabled ?? true) ? undefined : GAMING_ENTRY.notifyBattleEnd,
          compare: 'poi.notify.battleEnd.onlyBackground',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyBattleEndMuted,
          label: 'Notify only when muted',
          // Matches the existing control: depends only on battleEnd.enabled, not the master switch.
          blockedBy: (c) =>
            (c.poi?.notify?.battleEnd?.enabled ?? true) ? undefined : GAMING_ENTRY.notifyBattleEnd,
          compare: 'poi.notify.battleEnd.onlyMuted',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.notifyOthers,
          label: 'Others',
          blockedBy: (c) =>
            (c.poi?.notify?.enabled ?? true) ? undefined : GAMING_ENTRY.notifications,
          compare: 'poi.notify.others.enabled',
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'gaming.pre-sortie',
      title: 'Pre-Sortie Check',
      entries: [
        {
          id: GAMING_ENTRY.shipSlotCheck,
          label: 'setting:ship slots',
          compare: 'poi.mapStartCheck.ship.enable',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.shipSlotThreshold,
          label: 'Threshold',
          qualifier: 'setting:ship slots',
          aliases: ['setting:ship slots'],
          blockedBy: (c) =>
            c.poi?.mapStartCheck?.ship?.enable ? undefined : GAMING_ENTRY.shipSlotCheck,
          compare: 'poi.mapStartCheck.ship.minFreeSlots',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.itemSlotCheck,
          label: 'setting:item slots',
          compare: 'poi.mapStartCheck.item.enable',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.itemSlotThreshold,
          label: 'Threshold',
          qualifier: 'setting:item slots',
          aliases: ['setting:item slots'],
          blockedBy: (c) =>
            c.poi?.mapStartCheck?.item?.enable ? undefined : GAMING_ENTRY.itemSlotCheck,
          compare: 'poi.mapStartCheck.item.minFreeSlots',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.eventSortieCheck,
          label: 'Display Event Ship Locking Notification',
          compare: 'poi.eventSortieCheck.enable',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.expeditionResupplyCheck,
          label: 'Display Expedition Resupply Notification',
          compare: 'poi.expeditionResupplyCheck.enable',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.unusedEquipmentCheck,
          label: 'Display Unused Equipment Slot Notification',
          compare: 'poi.unusedEquipmentSlotCheck.enable',
        } satisfies SettingsEntry,
        {
          id: GAMING_ENTRY.unusedEquipmentIgnoreUnlocked,
          label: 'Ignore Unlocked Ships',
          blockedBy: (c) =>
            c.poi?.unusedEquipmentSlotCheck?.enable ? undefined : GAMING_ENTRY.unusedEquipmentCheck,
          compare: 'poi.unusedEquipmentSlotCheck.ignoreUnlocked',
        } satisfies SettingsEntry,
      ],
    },
  ],
})
