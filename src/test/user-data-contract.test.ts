import { assertUserDataContract } from "@antelopejs/interface-dms/user-data-contract";

describe("[integration] user data contract", () => {
  it("declares that Lang keeps no user data: it registers no table, and deleting a user leaves no finding", async () => {
    await assertUserDataContract({ userData: "none", tables: [] });
  });
});
