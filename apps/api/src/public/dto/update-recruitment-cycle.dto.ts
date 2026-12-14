import { IsIn } from "class-validator";

export class UpdateRecruitmentCycleDto {
  @IsIn(["OPEN", "CLOSED", "ARCHIVED"])
  status!: "OPEN" | "CLOSED" | "ARCHIVED";
}
