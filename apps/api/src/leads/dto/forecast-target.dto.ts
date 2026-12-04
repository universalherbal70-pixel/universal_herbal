import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import type { ForecastPeriod } from "@herbal/types";

export class ForecastTargetQueryDto {
  @IsIn(["month", "quarter"])
  period!: ForecastPeriod;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  periodStart!: string;
}

export class SaveForecastTargetDto extends ForecastTargetQueryDto {
  @IsString()
  ownerId!: string;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  amount!: number;
}

export class ForecastQueryDto extends ForecastTargetQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ownerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
