import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export enum AccountTypeEnum {
  ASSET = 'ASSET',
  LIABILITY = 'LIABILITY',
  EQUITY = 'EQUITY',
  REVENUE = 'REVENUE',
  EXPENSE = 'EXPENSE',
}

export enum VoucherTypeEnum {
  JOURNAL = 'JOURNAL',
  PAYMENT = 'PAYMENT',
  RECEIPT = 'RECEIPT',
  CONTRA = 'CONTRA',
  CREDIT_NOTE = 'CREDIT NOTE',
  DEBIT_NOTE = 'DEBIT NOTE',
}

export class FinanceVoucherQueryDto {
  @ApiPropertyOptional({ enum: VoucherTypeEnum, example: VoucherTypeEnum.JOURNAL })
  @IsEnum(VoucherTypeEnum)
  @IsOptional()
  type?: VoucherTypeEnum;

  @ApiPropertyOptional({ example: 'POSTED' })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  limit?: number;
}

export class CreateVoucherDto {
  @ApiProperty({ example: 'JV-2026-001' })
  @IsString()
  @IsNotEmpty()
  voucherNo: string;

  @ApiProperty({ enum: VoucherTypeEnum, example: VoucherTypeEnum.JOURNAL })
  @IsEnum(VoucherTypeEnum)
  @IsNotEmpty()
  type: VoucherTypeEnum;

  @ApiPropertyOptional({ example: '2026-05-07' })
  @IsString()
  @IsOptional()
  date?: string;

  @ApiProperty({ example: 45000.0 })
  @IsNumber()
  @IsNotEmpty()
  amount: number;

  @ApiProperty({ example: '1010 - Cash & Bank Account' })
  @IsString()
  @IsNotEmpty()
  debitAccount: string;

  @ApiProperty({ example: '2010 - Accounts Payable' })
  @IsString()
  @IsNotEmpty()
  creditAccount: string;

  @ApiPropertyOptional({ example: 'Payment for Raw Material Purchase PB-2024-001' })
  @IsString()
  @IsOptional()
  narration?: string;
}

export class CreateAccountDto {
  @ApiProperty({ example: '1012' })
  @IsString()
  @IsNotEmpty()
  accountCode: string;

  @ApiProperty({ example: 'HDFC Current Account' })
  @IsString()
  @IsNotEmpty()
  accountName: string;

  @ApiProperty({ enum: AccountTypeEnum, example: AccountTypeEnum.ASSET })
  @IsEnum(AccountTypeEnum)
  @IsNotEmpty()
  accountType: AccountTypeEnum;

  @ApiPropertyOptional({ example: 0.0 })
  @IsNumber()
  @IsOptional()
  balance?: number;

  @ApiPropertyOptional({ example: 'INR' })
  @IsString()
  @IsOptional()
  currency?: string;
}

export class UpdateAccountDto {
  @ApiPropertyOptional({ example: 'HDFC Current Account' })
  @IsString()
  @IsOptional()
  accountName?: string;

  @ApiPropertyOptional({ enum: AccountTypeEnum, example: AccountTypeEnum.ASSET })
  @IsEnum(AccountTypeEnum)
  @IsOptional()
  accountType?: AccountTypeEnum;

  @ApiPropertyOptional({ example: 100000.0 })
  @IsNumber()
  @IsOptional()
  balance?: number;
}

export class UpdateVoucherDto {
  @ApiPropertyOptional({ example: 'JV-2026-001' })
  @IsString()
  @IsOptional()
  voucherNo?: string;

  @ApiPropertyOptional({ enum: VoucherTypeEnum, example: VoucherTypeEnum.JOURNAL })
  @IsEnum(VoucherTypeEnum)
  @IsOptional()
  type?: VoucherTypeEnum;

  @ApiPropertyOptional({ example: '2026-05-07' })
  @IsString()
  @IsOptional()
  date?: string;

  @ApiPropertyOptional({ example: 45000.0 })
  @IsNumber()
  @IsOptional()
  amount?: number;

  @ApiPropertyOptional({ example: '1010 - Main Bank Account' })
  @IsString()
  @IsOptional()
  debitAccount?: string;

  @ApiPropertyOptional({ example: '2010 - Accounts Payable' })
  @IsString()
  @IsOptional()
  creditAccount?: string;

  @ApiPropertyOptional({ example: 'Updated narration' })
  @IsString()
  @IsOptional()
  narration?: string;

  @ApiPropertyOptional({ example: 'POSTED' })
  @IsString()
  @IsOptional()
  status?: string;
}
