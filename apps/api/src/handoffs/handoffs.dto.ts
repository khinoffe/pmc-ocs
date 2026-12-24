import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { HANDOFF_ACTIONS, HANDOFF_OFFICES, HandoffAction, HandoffOffice, LINKED_TYPES, LinkedType } from "./handoff.rules";

export class CreateHandoffDto {
  @IsIn(HANDOFF_OFFICES) fromOffice!: HandoffOffice;
  @IsIn(HANDOFF_OFFICES) toOffice!: HandoffOffice;
  @IsIn(LINKED_TYPES) linkedType!: LinkedType;
  @IsString() @MinLength(3) @MaxLength(60) linkedReference!: string;
  @IsString() @MinLength(10) @MaxLength(1000) summary!: string;
}

export class HandoffActionDto {
  @IsIn(HANDOFF_ACTIONS) action!: HandoffAction;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
