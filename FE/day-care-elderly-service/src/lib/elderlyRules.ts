/** Quy tắc ngày sinh người cao tuổi — giống BE (BLL/Common/ElderlyBirthDateAttribute.cs) */
export const ELDERLY_MIN_AGE = 60;
export const ELDERLY_MIN_BIRTH_YEAR = 1900;

/** Ngày sinh muộn nhất được nhận: đủ 60 tuổi tính đến hôm nay */
export function latestElderlyBirthDate(today = new Date()): Date {
  return new Date(today.getFullYear() - ELDERLY_MIN_AGE, today.getMonth(), today.getDate());
}

const pad = (n: number) => String(n).padStart(2, "0");
export const elderlyAgeMessage = () => {
  const d = latestElderlyBirthDate();
  return `Người cao tuổi phải từ ${ELDERLY_MIN_AGE} tuổi trở lên (sinh vào hoặc trước ngày ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}).`;
};
