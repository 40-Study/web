"use client";

import { useState, useRef, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Camera, Loader2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuthStore } from "@/stores/auth.store";
import { useMe, useUpdateProfile } from "@/hooks/queries/use-auth";
import { USER_NAME_RULE_MESSAGE, USERNAME_TAKEN_MESSAGE, isUsernameTakenError, validateUserName } from "@/lib/user-name";
import { PHONE_FORMAT_MESSAGE, normalizePhone } from "@/lib/phone";

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

const profileSchema = z.object({
  fullName: z
    .string()
    .min(2, "Tên tối thiểu 2 ký tự")
    .max(100, "Tên tối đa 100 ký tự"),
  // Cùng luật với backend và với trang đăng ký (lib/user-name.ts): cho '_', không cho '@'/email.
  username: z.string().refine((v) => validateUserName(v) === null, USER_NAME_RULE_MESSAGE),
  bio: z.string().max(160, "Tiểu sử tối đa 160 ký tự").optional(),
  // Để trống được; có nhập thì phải chuẩn hoá được sang E.164 như backend yêu cầu (P-03).
  phone: z
    .string()
    .optional()
    .refine((v) => !v?.trim() || normalizePhone(v) !== null, PHONE_FORMAT_MESSAGE),
});

type ProfileFormData = z.infer<typeof profileSchema>;

export function ProfileSettings() {
  const { user } = useAuthStore();
  const { data: profileData, isLoading: isLoadingProfile } = useMe();
  const updateProfile = useUpdateProfile();
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: "",
      username: "",
      bio: "",
      phone: "",
    },
  });

  // Update form when profile data is loaded
  useEffect(() => {
    if (profileData) {
      reset({
        fullName: profileData.full_name || "",
        username: profileData.username || "",
        bio: profileData.bio || "",
        phone: profileData.phone || "",
      });
    }
  }, [profileData, reset]);

  const bio = watch("bio") || "";

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAvatarError(null);
    if (!file) return;

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setAvatarError("Chỉ chấp nhận ảnh JPG, PNG hoặc WebP");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setAvatarError("Ảnh phải nhỏ hơn 2MB");
      return;
    }

    setAvatarFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setAvatarPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const onSubmit = async (data: ProfileFormData) => {
    updateProfile.mutate(
      {
        full_name: data.fullName,
        username: data.username || undefined,
        // D5 (QA vòng 2): gửi "" khi người dùng xoá trắng — `|| undefined` làm mất trường khỏi
        // body nên backend (chỉ ghi khi field có mặt) giữ nguyên giá trị cũ. Backend nhận "" và
        // ghi rỗng đúng (auth_service.go UpdateMe; DTO bio chỉ validate max=1000).
        bio: data.bio ?? "",
        // Backend phân biệt 3 trạng thái: vắng mặt = giữ nguyên, null = XOÁ, chuỗi = đặt số mới.
        // Xoá trắng ô khi đang có SĐT -> gửi null. Tài khoản vốn chưa có SĐT mà ô trống thì không
        // gửi gì (không có gì để xoá, và "" không phải số hợp lệ).
        phone: data.phone?.trim() ? normalizePhone(data.phone) : profileData?.phone ? null : undefined,
      },
      {
        // Q8-PG-02 (C19): 409 ERR_USERNAME_EXISTS hiện dưới ô Username (hook đã bỏ toast cho mã này).
        onError: (error) => {
          if (isUsernameTakenError(error)) setError("username", { type: "server", message: USERNAME_TAKEN_MESSAGE });
        },
      }
    );
  };

  const hasChanges = isDirty || avatarFile !== null;

  // Display values - prefer profile data, fallback to auth store
  const displayName = profileData?.full_name || user?.name || "Người dùng";
  const displayEmail = profileData?.email || user?.email || "";
  const displayAvatar = avatarPreview || profileData?.avatar_url || user?.avatar;

  if (isLoadingProfile) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">Hồ sơ</h2>
          <p className="text-sm text-muted-foreground mt-1">Cập nhật thông tin cá nhân của bạn</p>
        </div>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Hồ sơ</h2>
        <p className="text-sm text-muted-foreground mt-1">Cập nhật thông tin cá nhân của bạn</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Avatar */}
        <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
          <div className="flex items-center gap-6">
            <div className="relative group">
              <Avatar
                size="xl"
                src={displayAvatar}
                fallback={displayName}
                className="w-20 h-20 ring-4 ring-border"
              />
              <Button
                type="button"
                variant="ghost"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Đổi ảnh đại diện"
                className="absolute inset-0 h-auto w-auto rounded-full bg-black/40 opacity-0 transition-opacity hover:bg-black/40 focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Camera className="h-5 w-5 text-white" />
              </Button>
              {/* eslint-disable-next-line react/forbid-elements -- ô chọn tệp ẩn, được nút Đổi ảnh đại diện (Button) kích hoạt */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>
            <div>
              <p className="font-medium text-foreground">{displayName}</p>
              <p className="text-sm text-muted-foreground">{displayEmail}</p>
              {profileData?.username && (
                <p className="text-sm text-primary-600 dark:text-primary-400">@{profileData.username}</p>
              )}
              <Button
                type="button"
                variant="link"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 h-auto p-0 text-sm"
              >
                Thay đổi ảnh đại diện
              </Button>
              {avatarError && <p className="text-xs text-red-700 mt-1">{avatarError}</p>}
            </div>
          </div>
        </div>

        {/* Form fields */}
        <div className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <Label htmlFor="fullName">Họ và tên</Label>
              <Input
                id="fullName"
                {...register("fullName")}
                error={errors.fullName?.message}
                placeholder="Nguyễn Văn A"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Tên đăng nhập</Label>
              <div className="relative">
                {/* Q9-STU-03: "@" neo vào ô nhập (h-10 như Input), không căn giữa wrapper vì wrapper còn chứa dòng lỗi bên dưới. */}
                <span data-testid="username-prefix" className="pointer-events-none absolute left-3 top-0 flex h-10 items-center text-muted-foreground text-sm">@</span>
                <Input
                  id="username"
                  {...register("username")}
                  error={errors.username?.message}
                  placeholder="username"
                  className="pl-8 rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Số điện thoại</Label>
            <Input
              id="phone"
              {...register("phone")}
              placeholder="0912345678 hoặc +84912345678"
              className="rounded-xl"
              error={errors.phone?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="bio">Tiểu sử</Label>
            <Textarea
              id="bio"
              {...register("bio")}
              error={errors.bio?.message}
              placeholder="Giới thiệu ngắn về bạn..."
              maxLength={160}
              rows={3}
              className="rounded-xl"
            />
            <p className="text-xs text-muted-foreground text-right">{bio.length}/160</p>
          </div>
        </div>

        {/* Submit */}
        <div className="flex justify-end">
          <Button
            type="submit"
            className="rounded-xl px-8"
            disabled={!hasChanges || updateProfile.isPending}
          >
            {updateProfile.isPending ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </div>
      </form>
    </div>
  );
}
