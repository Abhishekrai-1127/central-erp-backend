import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { FinanceService } from './finance.service';
import {
  FinanceVoucherQueryDto,
  CreateVoucherDto,
  UpdateVoucherDto,
  CreateAccountDto,
  UpdateAccountDto,
} from './dto/finance.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/user-role.enum';

@ApiTags('Finance')
@Controller('finance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('accounts')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Fetch Chart of Accounts & General Ledger balances' })
  @ApiResponse({ status: 200, description: 'Returns Chart of Accounts.' })
  getAccounts() {
    return this.financeService.getAccounts();
  }

  @Post('accounts')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Create a new ledger account in Chart of Accounts' })
  @ApiResponse({ status: 201, description: 'Ledger account created successfully.' })
  createAccount(@Body() createAccountDto: CreateAccountDto) {
    return this.financeService.createAccount(createAccountDto);
  }

  @Put('accounts/:id')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Update a ledger account name, type, or balance' })
  @ApiResponse({ status: 200, description: 'Ledger account updated successfully.' })
  updateAccount(@Param('id') id: string, @Body() updateAccountDto: UpdateAccountDto) {
    return this.financeService.updateAccount(id, updateAccountDto);
  }

  @Delete('accounts/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Soft-delete a ledger account from Chart of Accounts' })
  @ApiResponse({ status: 200, description: 'Ledger account soft-deleted successfully.' })
  deleteAccount(@Param('id') id: string) {
    return this.financeService.deleteAccount(id);
  }

  @Get('vouchers')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'List journal / payment / receipt / contra / credit & debit note vouchers' })
  @ApiResponse({ status: 200, description: 'Returns financial vouchers list.' })
  getVouchers(@Query() query: FinanceVoucherQueryDto) {
    return this.financeService.getVouchers(query);
  }

  @Post('vouchers')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Post financial voucher entry' })
  @ApiResponse({ status: 201, description: 'Voucher posted successfully.' })
  createVoucher(@Body() createVoucherDto: CreateVoucherDto) {
    return this.financeService.createVoucher(createVoucherDto);
  }

  @Put('vouchers/:id')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Update a posted financial voucher and adjust ledger balances' })
  @ApiResponse({ status: 200, description: 'Voucher updated successfully.' })
  updateVoucher(@Param('id') id: string, @Body() updateVoucherDto: UpdateVoucherDto) {
    return this.financeService.updateVoucher(id, updateVoucherDto);
  }

  @Delete('vouchers/:id')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({ summary: 'Soft-delete a financial voucher and reverse ledger balances' })
  @ApiResponse({ status: 200, description: 'Voucher deleted successfully.' })
  deleteVoucher(@Param('id') id: string) {
    return this.financeService.deleteVoucher(id);
  }

  @Get('tax-summary')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTANT, UserRole.PURCHASE_OFFICER)
  @ApiOperation({ summary: 'Fetch aggregated CGST, SGST, IGST liabilities & ITC' })
  @ApiResponse({ status: 200, description: 'Returns aggregated tax summary.' })
  getTaxSummary() {
    return this.financeService.getTaxSummary();
  }
}
