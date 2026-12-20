import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  TariffSettingsClient,
  type EditableParkingSettings,
  type EditableTariffRule,
} from "@/components/TariffSettingsClient";
import type { TariffVehicleType } from "@/domain/tariffs/calculateFee";

const VEHICLE_ORDER: TariffVehicleType[] = ["MOTO", "CAR", "BIKE", "HEAVY"];

const DEFAULT_TARIFFS: Record<TariffVehicleType, EditableTariffRule> = {
  MOTO: {
    vehicleType: "MOTO",
    billingMode: "FRACTION",
    unitPriceCop: 1500,
    fractionMinutes: 30,
    firstHourPriceCop: 2500,
    graceMinutes: 5,
    dailyCapCop: 10000,
    nightFlatPriceCop: null,
    nightStartHour: null,
    nightEndHour: null,
    roundingStepCop: 100,
    isActive: true,
  },
  CAR: {
    vehicleType: "CAR",
    billingMode: "FRACTION",
    unitPriceCop: 2500,
    fractionMinutes: 30,
    firstHourPriceCop: 4500,
    graceMinutes: 5,
    dailyCapCop: 18000,
    nightFlatPriceCop: null,
    nightStartHour: null,
    nightEndHour: null,
    roundingStepCop: 100,
    isActive: true,
  },
  BIKE: {
    vehicleType: "BIKE",
    billingMode: "FLAT",
    unitPriceCop: 2000,
    fractionMinutes: 60,
    firstHourPriceCop: null,
    graceMinutes: 5,
    dailyCapCop: null,
    nightFlatPriceCop: null,
    nightStartHour: null,
    nightEndHour: null,
    roundingStepCop: 100,
    isActive: true,
  },
  HEAVY: {
    vehicleType: "HEAVY",
    billingMode: "HOUR",
    unitPriceCop: 7000,
    fractionMinutes: 60,
    firstHourPriceCop: null,
    graceMinutes: 5,
    dailyCapCop: 30000,
    nightFlatPriceCop: null,
    nightStartHour: null,
    nightEndHour: null,
    roundingStepCop: 100,
    isActive: true,
  },
};

export default async function TariffsPage() {
  const { parking } = await requireActiveSession({
    allowRoles: ["OWNER"],
  });

  if (!parking) return null;

  const dbTariffs = await prisma.tariffRule.findMany({
    where: { parkingId: parking.id },
  });
  const byType = new Map(dbTariffs.map((t) => [t.vehicleType, t]));

  const initialTariffs: EditableTariffRule[] = VEHICLE_ORDER.map(
    (vehicleType) => {
      const found = byType.get(vehicleType);
      if (!found) return DEFAULT_TARIFFS[vehicleType];
      return {
        vehicleType: found.vehicleType,
        billingMode: found.billingMode,
        unitPriceCop: found.unitPriceCop,
        fractionMinutes: found.fractionMinutes,
        firstHourPriceCop: found.firstHourPriceCop,
        graceMinutes: found.graceMinutes,
        dailyCapCop: found.dailyCapCop,
        nightFlatPriceCop: found.nightFlatPriceCop,
        nightStartHour: found.nightStartHour,
        nightEndHour: found.nightEndHour,
        roundingStepCop: found.roundingStepCop,
        isActive: found.isActive,
      };
    }
  );

  const initialParking: EditableParkingSettings = {
    name: parking.name,
    address: parking.address ?? "",
    city: parking.city ?? "",
    phone: parking.phone ?? "",
    capacityCars: parking.capacityCars,
    capacityMotos: parking.capacityMotos,
    capacityBikes: parking.capacityBikes,
    ticketFooter: parking.ticketFooter ?? "",
  };

  return (
    <TariffSettingsClient
      initialTariffs={initialTariffs}
      initialParking={initialParking}
      timezone={parking.timezone}
    />
  );
}
