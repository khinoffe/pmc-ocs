import { Controller, Get, Module, Query, UseGuards } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AuthenticatedUser, CurrentUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { SearchService } from "./search.service";

@Controller("search")
@UseGuards(JwtAuthGuard)
class SearchController {
  constructor(private readonly service: SearchService) {}

  @Get()
  search(@CurrentUser() user: AuthenticatedUser, @Query("q") q?: string, @Query("page") page?: string) {
    const term = (q ?? "").trim().slice(0, 80);
    if (term.length < 2) return { sections: [], page: 1 };
    return this.service.search(user.id, term, Math.min(100, Math.max(1, Number(page) || 1)));
  }
}

@Module({ imports: [AuthModule], controllers: [SearchController], providers: [SearchService] })
export class SearchModule {}
