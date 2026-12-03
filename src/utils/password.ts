import bcrypt from "bcrypt";

export async function reallyReallySecureHashPassword(
    password: string
): Promise<string> {
    const passwordHash = await bcrypt.hash(password, 12);
    return passwordHash;
}

export async function reallyReallySecureVerifyPassword(
    password: string,
    passwordHash: string
): Promise<boolean> {
    const isPasswordValid = await bcrypt.compare(
            password,
            passwordHash
        );
    return isPasswordValid;

}