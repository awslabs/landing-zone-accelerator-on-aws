# Change Log

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.17.2] - 2026-12-09

### Fixed

- fix(tagging): restore support for overriding the generated `Accelerator` tag with an `Accelerator` tag in the `global-config.yaml` `tags` section, which v1.17.0 ignored for most resources. Only deployments that set this tag are affected: they get their configured value back on the first pipeline run after upgrading, the `Accelerator` tag on all LZA-tagged resources is updated in place, and no resources are renamed or replaced. If such a deployment changed an IPAM pool's `allocationResourceTags` to match the v1.17.0 or v1.17.1 `Accelerator` value, change it back to the configured value; otherwise new allocations from that pool fail
- fix(guardduty): skip the GuardDuty module when `enable` is `false` and there is no module state for GuardDuty, for example on the first run after upgrading from a version before 1.17.0, instead of disabling GuardDuty, which may have been enabled outside the accelerator. With module state, `enable: false` still disables GuardDuty. Without module state, the module cannot tell GuardDuty enabled by the custom resources of an earlier version from GuardDuty enabled outside the accelerator, so if `enable` is changed to `false` in the same pipeline run as the upgrade from a custom resource version, GuardDuty stays enabled. To turn it off, set `enable` to `true` for one pipeline run, then set it to `false`. This change does not re-enable GuardDuty that a pipeline run on 1.17.0 or 1.17.1 already disabled, because that run saved module state
- fix(macie): skip the Macie module when `enable` is `false` and there is no module state for Macie, for example on the first run after upgrading from a version before 1.16.0, instead of disabling Macie, which may have been enabled outside the accelerator. With module state, `enable: false` still disables Macie. Without module state, the module cannot tell Macie enabled by the custom resources of an earlier version from Macie enabled outside the accelerator, so if `enable` is changed to `false` in the same pipeline run as the upgrade from a custom resource version, Macie stays enabled. To turn it off, set `enable` to `true` for one pipeline run, then set it to `false`. This change does not re-enable Macie that a pipeline run on 1.16.0 through 1.17.1 already disabled, because that run saved module state
- fix(guardduty): use `cdkOptions.customDeploymentRole` for the GuardDuty module's cross-account operations when it is configured and `cdkOptions.useManagementAccessRole` is not set, like the other modules (behavior change: previously always used `managementAccountAccessRole`). No action needed when LZA creates the deployment role; if you bring your own role via `cdkOptions.useExistingRoles`, it must allow the management account to assume it and grant the GuardDuty module's actions before upgrading, otherwise the GuardDuty module fails with AccessDenied. See Bootstrap docs and MODULE_SESSION_POLICIES.
- fix(deps): remediate CRITICAL CVE (cross-spawn)

## [1.17.1] - 2026-11-20

### Added

- feat(release): generate, retain, and publish CycloneDX SBOMs for the installed source tree and final container archive with each release
- feat(installer): support the AWS European Sovereign Cloud (`aws-eusc`) partition in the CodePipeline installer stack and the pipeline approval stage review link

### Changed

- enhance(identity-center): log a validation warning when two `identityCenterAssignments` entries grant the same principal the same permission set on the same account, because editing, renaming, or deleting one of them also removes the access the other still declares. The warning does not fail the pipeline. To consolidate them without losing access, remove the shared principals from one entry, then change the other entry so it recreates the access

### Fixed

- fix(logging): restrict the central logs bucket KMS ARN parameter access role's trust policy to accelerator-prefixed roles in the organization; previously any principal in the organization could assume the role because the caller restriction was evaluated after role assumption
- fix(metadata): use the configured bucket name prefix for Accelerator Metadata Lambda access when the pipeline qualifier defaults to `aws-accelerator`, while preserving custom qualifiers that name buckets in external-pipeline deployments
- fix(prepare): in external deployments, use the management account as the credential account for stack resource retention so an external pipeline account that is also an LZA deployment target is accessed through the configured account role; previously its SecurityStack and NetworkAssociationsStack were queried with management-account credentials, falsely recorded as `NOT_FOUND`, and left without retention policies before migrated GuardDuty, Macie, or Transit Gateway resources were removed. Existing `NOT_FOUND` retention records for the external pipeline account are retried with the corrected credentials; `NOT_FOUND` stays final for all other accounts
- fix(organizations): stop a stack that shares an AWS Organizations policy with the stack that owns it from detaching or deleting that policy during a rollback, a stack deletion or a resource removal. The home Region OrganizationsStack owns tag policies, and the AccountsStack owns service control policies, resource control policies and declarative policies. Previously a rollback in another stack, such as the OrganizationsStack of a newly added Region that failed to create, deleted the policy for the whole organization, and later pipeline runs failed with `PolicyNotFoundException`. Affected deployments must recover as described in Troubleshooting > Recovering shared AWS Organizations policies after a rollback
- fix(networking): when useV2Stacks is enabled, apply `vpcFlowLogs.destinationsConfig.cloudWatchLogs.retentionInDays` to the CloudWatch Logs log group of VPC flow logs created by the V2 VPC stacks; previously these log groups always used the global-config `cloudwatchLogRetentionInDays`. When `retentionInDays` is not set, the global value is still used, matching the V1 network stacks. On the next pipeline run, existing V2 flow log groups change to the configured retention, and lowering it permanently deletes log events older than the new period
- fix(networking): log a warning during config validation and during synthesis when a gateway or interface endpoint's `policy`, or the VPC's `defaultPolicy`, is not applied because the accelerator treats the endpoint's service as not supporting VPC endpoint policies; previously the policy was dropped without a message and the endpoint was deployed without it. The endpoint is still deployed without the policy, so no deployed resource changes. The warning does not fail the pipeline. To stop it, set `applyPolicy: false` on the endpoint
- fix(logging): add the accelerator subscription filter to `LOG_GROUP` subscription log groups with up to four existing filters (the CloudWatch Logs quota is five), and retain the CloudWatch Logs KMS key when a first `LoggingStack` deployment fails. Previously two existing filters failed the deployment and the rollback scheduled the key for deletion, leaving log groups encrypted with it unusable. A log group with five filters is skipped with a warning. To recover affected log groups, see Troubleshooting > Recovering log groups encrypted with a deleted accelerator CloudWatch Logs key
- fix(identity-center): delete the previous account assignment when an Identity Center assignment's principal is removed, swapped, or changed between `principals` and the deprecated `principalId`; previously only removed accounts were cleaned up, so the old principal kept access. This also deletes a matching assignment created outside the accelerator. A removed principal that no longer exists in the identity store is skipped. Assignments left behind by earlier updates must be deleted manually. Swapping principals on an assignment that targets a very large number of accounts can reach the 15 minute Lambda timeout; split such a change across deployments

## [1.17.0] - 2026-10-28

### Added

- feat(modules): consume configured direct account targets for AWS Organizations tag and backup policies so existing targets take effect after upgrade
- feat(config): add configurationValidationMode (off/warn/strict) to detect unrecognized keys in config files
- feat(ec2): add blockPublicAmi configuration to block public access to AMIs across organization accounts
- feat(networking): add encryptionSupport option to transit gateway config to enable VPC Encryption Controls support
- feat(config): add support for AWS Config Custom Policy (Guard-based) rules via `awsConfig.ruleSets[].rules[].type: CustomPolicy`
- feat(diff-viewer): render module runner dry-run output as a Modules section in the HTML diff viewer
- feat(guardduty): migrate GuardDuty from CloudFormation custom resources to SDK-based module with `disabledRegions` and `overrideExisting` config options
- feat(guardduty): control EKS Audit Log Monitoring and EKS Runtime Monitoring independently via new `centralSecurityServices.guardduty.eksProtection.auditLogs` and `eksProtection.runtimeMonitoring` flags, so EKS Audit Logs can be enabled without EKS Runtime Monitoring (e.g. in Regions where runtime monitoring is unavailable). The legacy `eksProtection.enable` flag still enables both features together and is mutually exclusive with the new granular flags (config validation fails if both are set). Legacy `eksProtection.enable: true` therefore enables both EKS features for organization members, including EKS Runtime Monitoring (which has per-vCPU pricing); to keep runtime monitoring off, either set `runtimeMonitoring: false` (sends `EKS_RUNTIME_MONITORING` as DISABLED) or omit `runtimeMonitoring` entirely. An EKS feature that is not set in `eksProtection` is omitted from the GuardDuty request entirely (its feature name is not sent) rather than sent as DISABLED, so an EKS feature that is unavailable in a Region/partition (e.g. EKS Runtime Monitoring in `us-iso-east-1`) does not block configuring an available one such as EKS Audit Logs. In those Regions you must OMIT `runtimeMonitoring` rather than set it to `false`, because `false` still sends the (unsupported) `EKS_RUNTIME_MONITORING` name and the request is rejected. The other GuardDuty protection plans (EC2 malware, RDS, Lambda) are unchanged — they are still sent as DISABLED when not configured, since GuardDuty enables them on a new detector by default
- feat(config): manage global tags for AWS Config rules
- feat(config): add opt-in failOnConcurrentExecution guard that aborts a deployment when a newer pipeline execution supersedes the config table
- feat(iam): add `accessAnalyzer.accountAnalyzer` to create an account level IAM Access Analyzer external access analyzer in every account and enabled region. Optional `accountAnalyzer.deploymentTargets` scopes which accounts and regions receive the analyzer
- feat(data-perimeter): detect tampering of resource policies for the subset-check resource types (S3, KMS, IAM trust, Secrets Manager, ECR, SNS, SQS, OpenSearch, EventBridge, EFS, Backup vault, CodeArtifact, API Gateway). Duplicate-Sid and mandated-baseline drift are always detected; the statement-level check that flags appended permissive statements runs only when the `SourceAccount` allowlist is configured on the policy set. Detection only — remediation still never removes a statement
- feat(ssm): add optional `idleSessionTimeout`, `maxSessionDuration`, `cloudWatchStreamingEnabled`, and `shellProfile` to `logging.sessionManager`, written to the Session Manager document only when configured
- feat(installer-container): publish the installer ECS task's VPC, subnet, and security group IDs to stack-scoped SSM parameters under `/<prefix>/<stackName>/network/` (qualifier-scoped when using an external pipeline account); values resolve to the created resources or the customer-provided IDs when UseExistingVpc is Yes
- feat(customizations): add an optional `type` (`String`, `Number`, `List<Number>`, or `CommaDelimitedList`) to customization CloudFormation stack parameters so each value is passed to the template as the declared type; defaults to `String`
- feat(guardduty): enable the AWS Organizations trusted access that GuardDuty Malware Protection for EC2 requires (`malware-protection.guardduty.amazonaws.com`) from the management account when that protection is enabled in at least one Region
- feat(modules): add the `GUARDDUTY_OPERATION_TIMEOUT` (default 900000 ms) and `MACIE_OPERATION_TIMEOUT` (default 300000 ms) environment variables to raise the per-operation timeout of the GuardDuty and Macie modules in slower partitions or large organizations, and extend the GuardDuty member enrollment wait
- feat(account-tagging): add optional `tags` to accounts in `accounts-config.yaml`, applied to each account through AWS Organizations; LZA adds and updates these tags but does not remove them

### Fixed

- fix(control-tower): include the operation status message in the error and warning when an AWS Control Tower landing zone create, update or reset operation fails, so the pipeline log shows why the operation failed
- fix(guardduty): grant `organizations:ListRoots` to the GuardDuty delegated-admin enablement principal, which GuardDuty now requires for `EnableOrganizationAdminAccount`; without it greenfield installs with `guardduty.enable: true` failed at the Organization stage with an `organizations:ListRoots` AccessDeniedException
- fix(iam): set `SAML:aud` to the regional sign-in endpoint (`https://<region>.signin.amazonaws-eusc.eu/saml`) for `iam-config.yaml` `roleSets[].roles[].assumedBy[].type: provider` roles in the `aws-eusc` partition; previously the trust policy rendered an empty `SAML:aud` and `AssumeRoleWithSAML` could not succeed. Configure the identity provider with the regional SAML metadata from the same Region as the LZA home Region
- fix(networking): emit the transit gateway VPC attachment `options` block (`applianceModeSupport`, `dnsSupport`, `ipv6Support`, `securityGroupReferencingSupport`) in partitions other than `aws` and `aws-us-gov` (`aws-iso`, `aws-iso-b`, `aws-iso-e`, `aws-iso-f`, `aws-cn`, `aws-eusc`); previously these options were parsed and validated but silently dropped at synth, so the attachment was created with EC2 API defaults (`ApplianceModeSupport: disable`), breaking multi-AZ Network Firewall inspection VPCs. Only options explicitly set in config are emitted, so deployments that do not set `options` render an unchanged template
- fix(logging): honor `vpcFlowLogs` and `transitGatewayFlowLogs` custom `LogFormat` and tags in the `aws-iso` and `aws-iso-b` partitions; previously the ISO/ISO-B synth aspects unconditionally stripped `LogFormat`, `Tags`, and `MaxAggregationInterval` from every `AWS::EC2::FlowLog`, so `defaultFormat: false`/`customFields` and accelerator tags were silently discarded and flow logs fell back to the 14-field default format. Now that ADC CloudFormation supports `LogFormat` and `Tags` they are passed through. `MaxAggregationInterval` is still not supported in these partitions and continues to be stripped, so flow logs there keep the 600-second default aggregation interval. On upgrade, changing `LogFormat` replaces existing VPC and TGW flow logs; the retained `FlowLogsGroup` log group is not modified, so no log data is lost
- fix(deps): remediate CVEs flagged by the daily vulnerability scan by updating js-yaml 4.3.1->4.3.2 (CVE-2026-84375, HIGH), postcss 8.5.18->8.5.28 (CVE-2026-69153), vitest and @vitest/mocker 4.1.8->4.1.11 (CVE-2026-84373), and @humanfs/node 0.16.7->0.16.8 (GHSA-p498-v437-472g); @vitest/coverage-v8 is bumped to 4.1.11 to stay aligned with the vitest core version
- fix(deps): remediate HIGH CVEs (markdown-it, undici, vite)
- fix(networking): in external deployments, resolve Transit Gateway attachment SSM parameters for VPCs owned by the pipeline account by assuming into that account instead of reading with management-account credentials; previously the tgw-associations-and-propagations module failed with `SSM parameter not found` for any TGW-attached VPC owned by the account the pipeline runs in
- fix(logging): grant the log delivery service principal account-wide `s3:PutObject` on the VPC flow logs bucket so every VPC's S3 flow logs deliver; previously LZA relied on the VPC Flow Logs service to auto-attach the write permission per flow log, and concurrent creation of multiple VPCs' S3 flow logs in one account raced on the bucket policy and silently dropped some VPC path prefixes, causing AccessDenied on delivery
- fix(networking): synthesize Route 53 Resolver forward rules defined under `vpcRoute53Resolver.endpoints[].rules` at the VPC level, matching the existing `centralNetworkServices.route53Resolver` behavior
- fix(tagging): apply global-config tags as overridable defaults so a resource-level tag with the same key (e.g. on a VPC or route table) takes precedence
- fix(asea): import ASEA-created Customer Gateways and Site-to-Site VPN connections so their Transit Gateway VPN attachments can be referenced for route table association and propagation in network-config
- fix(prepare): defer stack-resources-retention for disabled opt-in Regions instead of failing the Prepare stage with `InvalidClientTokenId` when an added account has not yet enabled an opt-in Region listed in `enabledRegions`; the affected account/Region is skipped without persisting a terminal retention state and is retried on a later run once the Region is enabled
- fix(security-hub): fail the manage-automation-rules module when the Security Hub API rejects a rule instead of reporting the stage as successful
- fix(networking): look up a RAM-shared VPC's ID consumed and reconcile shared SSM parameters against live state
- fix(accelerator): surface the underlying cause and stack errors when CDK app assembly/synth fails, instead of logging only the generic `Assembly builder failed` wrapper
- fix(guardduty): auto-include the management and delegated-admin (Audit) accounts when guardduty.deploymentTargets omits them
- fix(macie): default `automatedDiscoveryEnabled` to `false` so Amazon Macie automated sensitive data discovery is opt-in. It defaulted to on in the SDK Macie module across the 1.16.x releases (1.16.0 through the last 1.16.x before 1.17.0); deployments on those versions that left the field unset had discovery enabled and it will be turned off on the first pipeline run after upgrading to 1.17.0. Set `centralSecurityServices.macie.automatedDiscoveryEnabled: true` to keep it enabled (also required when `classificationScopeExcludedBuckets` is set, otherwise config validation fails). Deployments before 1.16.0 are unaffected — the earlier Macie custom resource never enabled automated discovery
- fix(logging): only add the GuardDuty central-logs bucket prefix once — an inverted `useCustomPrefix` check in the opt-in-region loop added an unwanted `guardduty` prefix when a custom GuardDuty export prefix was configured alongside an opt-in region
- fix(config): preserve Config rule tag ownership and exclude ignored OU accounts from tag validation
- fix(config): preserve commas in String remediation parameters
- fix(organizations): preserve external policy attachments, use create-only reconciliation after failed executions, and reseed ownership after success
- fix(lambda): remove unused rolePolicyFile from targetDocumentLambda remediation config
- fix(networking): make ALB listener targetGroup optional for redirect and fixed-response, and reject it where not allowed
- fix(idc): missing org id for Identity Center dependency policy replacement
- fix(networking): validate transit gateway and IPAM pool shareTargets cover VPC deployment-target accounts
- fix(lambda): correct misleading SCP references in organization policy remediation lambda. SNS notification Subject lines changed from `Service Control Policy Remediation Failure/Success` to `Organization Policy Remediation Failure/Success`. Customers with email rules or automation matching the old Subject strings should update them after upgrade.
- fix(service-quotas): tolerate existing request on quota reapply
- fix(service-catalog): prefix portfolio propagation role to satisfy cross-account trust policy
- fix(ssm): correct SessionManagerLogging policy so logs:DescribeLogGroups is scoped to '*' and session-key encryption allows kms:GenerateDataKey
- fix(stacksets): reject deployment targets with no active accounts
- fix(service-catalog): ensure launch constraints wait for portfolio-product associations
- fix(constructs): retry RAM resource share invitation fetch on UnauthorizedException to handle eventual consistency
- fix(config): make custom Config rule frequency and triggering resources optional
- fix(scp): honor OU ignore flag when reverting SCP changes
- fix(identity-center): grant iam:CreateSAMLProvider to the assignment custom resource so management account assignments succeed with an external IdP
- fix(uninstaller): scope retained resources cleanup to owner stack
- fix(uninstaller): scope retained resource cleanup for the CDKToolkit bootstrap stack per account/region
- fix(networking): validate IPAM pool allocationResourceTags are satisfied by consuming VPCs
- fix(service-quotas): retry quota increase requests on active-request capacity exhaustion
- fix(config): make acceleratorMetadata readOnlyAccessRoleArns optional so it can be removed once added
- fix(identity-center): retry account assignment create and delete on ConflictException so concurrent assignments no longer fail the deployment
- fix(s3): add explicit DependsOn between bucket policy and bucket to prevent CloudFormation race condition (issue #402)
- fix(securityhub): skip deploymentTargets validation for disabled standards (issue #537)
- fix(customizations): support optional autoScalingGroupName for firewall and application auto scaling groups (note: setting this value on an existing auto scaling group forces resource replacement)
- fix(s3): allow expired object delete marker only lifecycle rules
- fix(cloudwatch): skip metric filters referencing the organization CloudTrail log group when the organization trail is not enabled, preventing `The specified log group does not exist` failures (issue #327)
- fix(logging): default the account-level CloudWatch Logs subscription selectionCriteria to exclude LZA's own Firehose records-processor log group in the Log Archive account, preventing a log-delivery recursion when `subscription.type` is `ACCOUNT` and `selectionCriteria` is omitted. Operator-supplied selectionCriteria is unchanged (issue #1193)
- fix(identity-center): enable Identity Center delegated admin registration in the aws-eusc partition (issue #1160)
- fix(config): reject Identity Center assignment principalId values that are not identity store ids
- fix(pipeline): derive generated organization-config organizational units from the generated accounts instead of hard-coded names
- fix(installer): deploy the installer stages with the account deployment role and stop the redundant home region re-bootstrap when the pipeline account is not the management account
- fix(customizations): stop injecting the SOLUTION_ID environment variable into Lambda functions defined in customization CloudFormation templates.
- fix(networking): honor an explicit crossZoneLoadBalancing: false for Gateway and Network Load Balancers. This attribute was previously always rendered as true, so any existing GWLB/NLB configured with crossZoneLoadBalancing: false is currently running with cross-zone load balancing enabled; upgrading renders false and turns it off in place on the next deploy (mutable attribute, no resource replacement). Before upgrading, confirm targets/appliances are registered in every enabled Availability Zone so an AZ node with no healthy local target does not black-hole traffic.
- fix(sts): stop hardcoding the STS endpoint in the accelerator pipeline/CLI execution environment and the `@aws-lza` modules, so the AWS SDK resolves the regional endpoint natively and honors the standard `AWS_ENDPOINT_URL_STS` / `AWS_ENDPOINT_URL` and `AWS_USE_FIPS_ENDPOINT` overrides where those variables are present. This does not cover STS clients invoked inside Lambda custom resources, which do not receive these environment variables at runtime (issue #1183)
- fix(config): reject cdkOptions.centralizeBuckets set to false, which makes the accelerator bootstrap with the default CDK template instead of its custom template so the deployment roles the Prepare stage assumes are never created; this setting is unsupported in 1.14.0 and later
- fix(deps): remediate HIGH CVEs (brace-expansion, fast-uri, js-yaml, nanoid, postcss, ip-address, undici)
- fix(deps): remediate HIGH/CRITICAL CVEs (handlebars, fast-uri, undici, brace-expansion, source-map-js, ip-address, basic-ftp, markdown-it)
- fix(networking): create the wildcard record in the private hosted zone for centralized ecr-fips.dkr and bedrock-agentcore.gateway interface endpoints, matching ecr.dkr
- fix(accelerator): wait for each stack's `.diff` file to finish writing before the diff step counts them, so the review diff no longer fails intermittently with "Number of template files N does not match number of diff files M"
- fix(logging): keep `KmsKeyId` and `Tags` on CloudWatch Logs log groups in the `aws-us-gov` partition so the configured CMK is applied at creation. Breaking change for existing GovCloud deployments: on upgrade, existing log groups are updated in place to associate the CMK and apply tags, and log groups that were not yet CMK-encrypted start encrypting new log data with it; already ingested data is unchanged. Before upgrading, grant KMS permissions on the CMK to any principal outside the accelerator that reads or writes these log groups
- fix(control-tower): skip the AWS Control Tower Account Factory portfolio association during OU registration and stop creating the `<prefix>-CrossAccount-ServiceCatalog-Role` IAM role (`<prefix>` is the accelerator prefix, `AWSAccelerator` by default) in the `aws-eusc` partition, where AWS Service Catalog is not available; on upgrade, existing `aws-eusc` deployments delete this unused role from the Operations stack. If a policy was attached to or added on the role outside the accelerator, IAM rejects the delete with `DeleteConflict` and the Operations stack update rolls back in that account; remove that policy before upgrading
- fix(nfw): add stateful default action types drop_established_app_layer_to_server and alert_established_app_layer_to_server
- fix(networking): create the subnet IPv4 CIDR SSM parameter in share-target accounts for IPAM-allocated subnets when useV2Stacks is enabled, restoring V1 behavior
- fix(deps): update adm-zip 0.6.0->0.6.1 to remediate CVE-2026-77301 (HIGH, denial of service via uncontrolled memory allocation) flagged by the daily vulnerability scan
- fix(organizations): reduce Organizations API calls made by the Prepare stage SCP count validation so it no longer exceeds the 15 minute Lambda limit on large organizations; attached policy details from `ListPoliciesForTarget` are used directly instead of re-listing every SCP in the organization once per attached policy per target, `ListTagsForResource` results are cached per policy for the invocation, and phase start/end timing is logged so a timeout identifies the responsible validation phase
- fix(scp): apply `quarantineNewAccounts` in all partitions instead of commercial `aws` only
- fix(installer): grant organization-scoped cross-account read access to stack-resources-retention templates staged in the global region CDK assets bucket, so CloudFormation in member accounts can fetch them when the global region is not an enabled region; the grant is omitted when the management account is not in an organization, and existing global region toolkit stacks that predate the grant are re-bootstrapped on the next installer run
- fix(identity-center): report the Identity Center assignment custom resource as FAILED when a user or group lookup in the identity store fails; previously CloudFormation received SUCCESS and the assignment was silently not applied, so a deployment whose assignment references a missing principal now fails with the lookup error
- fix(identity-center): when a permission set is renamed or replaced, delete the account assignments that belonged to the previous permission set and create only the assignments that do not already exist
- fix(control-tower): allow in-place landing zone updates and resets when `controlTower.landingZone.version` matches the deployed landing zone version (3.1 and later), reusing the deployed manifest and overlaying only the accelerator-managed fields (governed Regions, Identity Center access, organization trail enablement, and log bucket retention); a version that matches neither the deployed nor the latest available version still fails
- fix(control-tower): grant `aws-controltower-ReadOnlyExecutionRole` in the Log Archive account `kms:Decrypt` on the centralized logging KMS key through an inline role policy and a key policy statement, reapplied on every run so the access survives a Control Tower repair that recreates the role
- fix(networking): create Route 53 hosted zones and record sets for VPC interface endpoints in dependency-ordered batches of five to avoid Route 53 `Rate exceeded` throttling
- fix(installer): set execute permissions on the solution's shell scripts when the source code is staged from Amazon S3
- fix(config): accept rule variables such as `$HOME_NET` or `[$HOME_NET]` in Network Firewall stateful rule header `source` and `destination`, including the built-in `HOME_NET` and `EXTERNAL_NET` variables, which no longer need a `ruleVariables.ipSets` declaration
- fix(security-hub): treat an omitted `excludeRegions` as an empty list when resolving the Security Hub module's target Regions instead of failing
- fix(iam): retry throttling and transient errors when creating service-linked roles and while waiting for the new role to become visible
- fix(scp): match only the IAM role name of the calling principal when deciding whether to skip reverting an SCP change

### Changed

- chore: upgrade to node24
- chore: replace Lerna with Yarn 4 (`packageManager: yarn@4.10.3`) for building and testing the solution packages
- chore(diagnostics): remove the installer-deployed Diagnostics Pack (stack, per-account cross-account access role, and report Lambda) now that pipeline failure diagnostics are collected automatically; the installer parameter EnableDiagnosticsPack is removed, so any deployment automation that passes that parameter must drop it before upgrading, and while the per-account DiagnosticsPackAccessRole is deleted on the next pipeline run, the termination-protected DiagnosticsPackStack in the pipeline account must be removed manually as documented in the troubleshooting guide
- chore(organizations): drop unread account status and name fields in move-account handler
- chore(guardduty): scope the module session policy's `s3:PutObject`/`s3:GetObject` to the findings-export destination instead of `Resource: "*"`
- docs(installer-container): document the Fargate On-Demand vCPU quota the deployment task needs (8 vCPU against an AWS default of 6) in the container guide and the cost and quotas page, and add AWS European Sovereign Cloud steps to the container guide: host the installer template in Amazon S3 in the partition (it is larger than the 51,200-byte inline limit) and copy the container image into a private Amazon ECR repository in the partition
- docs(customizations): correct misleading description of the auto scaling group `name` field (it is a logical config identifier, not the physical AWS auto scaling group name)
- docs(logging): call out on the `cloudwatchLogs.subscription` `type` and `selectionCriteria` properties that ACCOUNT mode auto-excludes the Firehose records-processor log group only when `selectionCriteria` is omitted, so an operator-supplied `selectionCriteria` must include that exclusion itself to avoid the recursion (issue #1193)

## [1.16.3] - 2026-09-14

### Fixed

- fix(accounts): wait for a newly created account to reach the ACTIVE lifecycle state before completing account creation, so provisioning succeeds in partitions/regions where a new account remains non-ACTIVE (e.g. PENDING_ACTIVATION) for several minutes after creation
- fix(accounts): in Prepare environment validation, poll a newly created account that is in the transient PENDING_ACTIVATION state until it becomes ACTIVE (bounded) before allowing the pipeline to proceed, and fail if it does not activate within the wait window; all other non-ACTIVE states still fail validation immediately
- fix(deps): remediate HIGH CVEs (js-yaml, fast-uri, smol-toml)

## [1.16.2] - 2026-08-31

### Fixed

- fix(deps): remediate HIGH CVEs (pacote, tar)
- fix(accounts): prefer AWS Organizations account State, exclude non-ACTIVE accounts from deployment targets, limit uninstaller cleanup to ACTIVE and PENDING_CLOSURE accounts, and retain legacy Status compatibility
- fix(asea): correct Route53 query log handling for LZA-created VPCs in ASEA-imported accounts
- fix(modules): honor cdkOptions.customDeploymentRole for module cross-account operations when configured (behavior change: previously always used managementAccountAccessRole). No action needed when LZA creates the deployment role; if you bring your own role via cdkOptions.useExistingRoles, it must allow the management account to assume it and grant each enabled module's actions before upgrading, otherwise module execution fails with AccessDenied. See Bootstrap docs and MODULE_SESSION_POLICIES.
- fix(logging): use a condition-based central logs S3 bucket policy for opt-in region Macie and GuardDuty service principals so LoggingStack no longer fails validation when an opt-in region is not activated

## [1.16.1] - 2026-08-17

### Fixed

- fix(deps): remediate HIGH CVEs (js-yaml, fast-uri, ip-address, nanoid, postcss, brace-expansion)
- fix(tgw): only delete route table associations/propagations that LZA previously created, preserving externally-created resources
- fix(tgw): only delete Direct Connect Gateway to Transit Gateway associations that LZA previously created, preserving externally-created associations


## [1.16.0] - 2026-07-24

### Added
- enhance(macie): migrate Amazon Macie to SDK module with organization-wide orchestration
- feat(accelerator): add diff viewer features
- feat(controltower): support parameters on enabled controls
- feat(diff): static html diff
- feat(iam): add maxSessionDuration to roleSets.roles[]
- feat(iam): add support for IAM role trust policy conditions in iam-config.yaml
- feat(module): add module diff viewer
- feat(module): add support for tgw-associations-and-propagations-module
- feat(modules): use zod to validate cli input
- feat(networking): add ability to specify hosted zone name
- feat(networking): add routeTableAssociations and routeTablePropagations to transit gateway connect config
- feat(networking): add tcp timeout property to gateway load balancer listener
- feat(networking): add tgw connect route table attachment
- feat(networking): added support for VPN route propagation on route table
- feat(security): add session policy framework for module least-privilege enforcement
- feat(uninstaller): add container build mode and OU-ignore filtering to uninstaller
- feat(validation): add validation for account references in config files
- feat: add 'name' tag to VPC endpoints on creation

### Fixed

- fix(accel): added in memory credential caching
- fix(accel): optimize node runtime install in codebuild
- fix(accel): optimize tar command during synth
- fix(accel): update credential cache entry point
- fix(accelerator): exclude global services from home-region quota requests
- fix(accelerator): exclude ignored ou accounts from bootstrap and stack deployment
- fix(asea): fix cross account propagations regression
- fix(asea): fix route table propagation lookup
- fix(asea): fix tgw peering route lookups
- fix(asea): fixed imported bucket logic for macie module
- fix(asea): tgw route propagation for new vpcs race condition when sharing multiple subnets from the same vpc
- fix(asea-resources): guard ASEA templateMap lookups in TGW peering route maps
- fix(aspects): add delivery stream overrides for iso-f
- fix(aspects): enabling organization trail in iso overrides
- fix(aspects): enabling organization trail in isob overrides
- fix(auditmanager): handle unsupported regions gracefully in enable-organization-admin-account
- fix(aws-lza): add aws-eusc global region and sts endpoint handling
- fix(cloudwatch): add DescribeKey permissions to new cloudwatch log event function
- fix(config): accept network firewall managed stateful refs alongside stateless rule groups
- fix(config): add policy replacement support for custom Config rule
- fix(config): add validation for enabled region list duplication
- fix(config): fix duplicate sns error in budget notification validator
- fix(config): inject AutomationAssumeRole when remediation parameters are omitted
- fix(config): support port ranges in nfw rule variable portsets
- fix(container): add missing identity center stage
- fix(container): copy source folder instead of tar
- fix(container): ecsExecutionRole uses amazonECSTaskExecutionRolePolicy
- fix(container): handle both source/ directory and source.tar.gz in staging copy
- fix(container): updated default imageUri to contain v
- fix(control-tower): enroll-accounts module filters ignored OUs from baseline status checks
- fix(control-tower): modify exclusion logic for CT Security OU #1008
- fix(controltower): update logic for kms key on update landing zone operations
- fix(dependencies): update xml parser version
- fix(deps): bump awscli-v1 asset to resolve cve
- fix(deps): bump fast-xml-parser and postcss to resolve cves
- fix(deps): bump fast-xml-parser from 5.3.8 to 5.5.6
- fix(deps): bump fast-xml-parser to 5.5.6 with SDK entity expansion fix
- fix(deps): resolve CVE form-data 4.0.6
- fix(iam): remove principal account from all-enabled for assume role
- fix(iam): support full ARN format for AWS managed policies
- fix(idc): poll async assignment status before returning success
- fix(installer): add codeConnections apis to github pipeline role
- fix(installer): bump module-infrastructure.yaml version to 1.16.0
- fix(installer-container): remove VpcCidr
- fix(kms): optInRegions user-handler lambdas encrypt env vars with lambda cmk
- fix(kms): skip opt-in region service principals in KMS key policies
- fix(logging): change throttling errors to warnings
- fix(macie): add retention module skip check before executing the module
- fix(macie): session policy missing SLR grant, macie module fails on member accounts
- fix(macie): skip module in partitions where Macie is unavailable
- fix(macie): treat ConflictException as success when Macie already enabled during concurrent enable
- fix(module): incorrect resource prefixes for module infra
- fix(module): re-added lza prefix param
- fix(module): use qualifier for external deployment module infra
- fix(modules): add module execution role to service catalog portfolio access principal
- fix(modules): pass in credential provider as mgmt credential to avoid session timeout
- fix(modules): skip non-existing accounts for stack retention module
- fix(modules): skip not active accounts for modules processing
- fix(network): add ssm/ssm-messages/ec2-messages interface endpoints to SharedServices-Main
- fix(network): use partition-aware vpc endpoint service name prefix
- fix(networking): add availability zone for ip target group registration
- fix(networking): Add validation for modifying IPAM allocations at VPC level
- fix(networking): adjust logic to support direct connect vif to support private long ASNs
- fix(networking): allow multiple domain names in dhcp options set
- fix(networking): cross account NLB targets
- fix(networking): filter owning account from RAM share principals
- fix(networking): fix v2 stack sg to sg references
- fix(networking): ipam pool lookup when multiple IPAMs defined
- fix(networking): resolve TGW peering accepter attachment lookup failure
- fix(nfw): add new stateful action types drop_established_app_layer and alert_established_app_layer
- fix(organizations): skip Identity Center delegated admin setup when not configured
- fix(pipeline): run bootstrap before modules in prepare stage
- fix(resource-retention): derive partition-aware s3 endpoint for cfn retention template url
- fix(s3): add account-level public access block disable action
- fix(security): make lookupKey optional for ResourceTypes config rules
- fix(security-hub): only deregister delegated admin for homeRegion
- fix(securityhub): normalize control id prefix matching for controlsToDisable
- fix(ssm): add back overwrite to put ssm param
- fix(ssm): forward credentials in GetSsmParametersValueModule for cross-account role chaining
- fix(ssm): use PutParameter with Overwrite for cross-account SSM params
- fix(transit-gateway): complete association move on Resource.AlreadyAssociated
- fix(triage): #1089 CloudWatch VPC flow logs should be optional
- fix(validate): revert passing management account credentials for external deployment
- fix(validation): external pipeline deployment config validation to use passed mgmt creds
- fix(validation): handle undefined tgw in dx gateway association validator
- fix(validator): validate account name and email length constraints before DynamoDB state persistence
- fix(validator): validate lookupKey for valid custom config rule lookup types
- fix(vpc): reject route entry when gateway endpoint service is not defined on the VPC
- fix: bump @aws-sdk packages to 3.1041.0 and remove fast-xml-parser resolution
- fix: eusc ebs encryption slr

### Changed

- chore(accelerator): bump AWS SDK to 3.1018.0, CDK to 2.246.0, and update tooling
- chore(dependencies): bump toolkit-lib to 1.36.0 and aws-cdk-lib to 2.262.0
- chore(dependencies): bump follow-redirects to 1.16.0 to resolve auth header leak
- chore(kms): add missing kms:DescribeKey permission to identity/resource policies
- chore(logging): add sourceOrgId condition to central s3 bucket policy
- chore(logging): update elb access logs bucket for service principal
- chore(scp): align default SCP attachment limits with new AWS quota of 10
- chore: remediate CVE-2026-33750 in brace-expansion
- chore: remediate CVE-2026-41907 in uuid
- chore: remediate CVE-2026-42264 in axios
- chore: remediate CVE-2026-42338 in ip-address
- chore: remediate CVE-2026-44240 in basic-ftp
- chore: remediate CVE-2026-44665 in fast-xml-builder
- chore: remediate CVE-2026-44705 in tmp
- chore: remediate CVE-2026-48988 in markdown-it
- chore: remediate CVE-2026-6322 in fast-uri
- chore: remediate GHSA-gv7w-rqvm-qjhr in esbuild

## [1.15.5] - 2026-06-02

### Fixed

- fix(asea): fix route table propagation lookup
- fix(deps): remediate CVE-2026-44705 in tmp [Tier 2]
- fix(deps): remediate CVE-2025-62718 in axios

### Changed

- chore(deps): upgrade vitest 3.2.4 to 4.1.8 (resolves CVE advisory 1120011)
- chore(deps): upgrade vite 7.3.2 to 8.0.16

## [1.15.4] - 2026-05-18

### Fixed

- fix(control-tower): enroll-accounts module filters ignored OUs from baseline status checks
- fix(deps): remediate CVE-2026-42338 in ip-address
- fix(deps): remediate CVE-2026-42264 in axios
- fix(deps): remediate CVE-2026-41907 in uuid
- fix(deps): remediate CVE-2026-44665 in fast-xml-builder
- fix(deps): remediate CVE-2026-44240 in basic-ftp
- fix(deps): remediate CVE-2026-6322 in fast-uri
- fix(deps): remediate CVE-2026-33750 in brace-expansion

### Changed

- chore: removed kmskey from iso and isob aspect

## [1.15.3] - 2026-05-04

### Fixed

- fix(asea): fix cross account propagations regression
- fix(aspects): enabling organization trail in iso overrides
- fix(cloudwatch): add DescribeKey permissions to new cloudwatch log event function
- fix(container): copy source folder instead of tar
- fix(container): handle both source/ directory and source.tar.gz in staging copy
- fix(deps): resolve basic-ftp HIGH vulnerability (5.2.2 → 5.3.0)
- fix(gitlab): synth and produce installer stack with unit tests
- fix(iam): support full ARN format for AWS managed policies
- fix(installer): add codeConnections apis to github pipeline role
- fix(organizations): skip Identity Center delegated admin setup when not configured

### Changed

- chore: update cfn-nag for GitHubPipelineRole to allow codeconnections
- chore(gitlab): add installer-container step in release
- chore(lza): make aws-lza package private
- docs: change example on awsConfig to Audit account
- enhance: rework create-container.sh for local dev use and document it
- enhance: service catalog documentation in customizations config
- fix: bump @aws-sdk packages to 3.1041.0 and remove fast-xml-parser resolution
- fix: resolve HIGH and MODERATE dev dependency vulnerabilities

## [1.15.2] - 2026-04-16

### Added

- feat(uninstaller): add container build mode and OU-ignore filtering to uninstaller

### Fixed

- fix(accelerator): exclude ignored ou accounts from bootstrap and stack deployment
- fix(ssm): use PutParameter with Overwrite for cross-account SSM params

### Changed

- chore(accelerator): bump AWS SDK to 3.1018.0, CDK to 2.246.0, and update tooling
- chore(dependencies): updated proxy-agent
- chore: added resolutions for axios and basic-ftp

## [1.15.1] - 2026-03-31

### Added

- feat(iam): add maxSessionDuration to roleSets.roles[]
- feat(iam): add support for IAM role trust policy conditions in iam-config.yaml
- feat(uninstaller): add support for container deployment

### Fixed

- fix(asea): tgw route propagation failure when adding a new vpc
- fix(aspects): enabling organization trail in isob overrides
- fix(aspects): add delivery stream overrides for iso-f
- fix(container): updated default imageUri to contain v
- fix(control-tower): modify exclusion logic for CT Security OU #1008
- fix(installer-container): remove VpcCidr
- fix(modules): pass in credential provider as mgmt credential to avoid session timeout
- fix(networking): add validation for modifying IPAM allocations at VPC level
- fix(networking): cross account NLB targets
- fix(networking): ssm parameter race condition when sharing multiple subnets from the same vpc with v2 stacks
- fix(ssm): add back overwrite to put ssm param
- fix(uninstaller): add support for accounts and OUs that are ignored

### Changed

- docs(validation): add validate-config instructions for external pipeline

## [1.15.0] - 2026-03-10

### Added

- feat(config): added support for yaml anchors in json schema
- feat(container): add installer and deployment support
- feat(container): add lza management account and organization unit to initial config
- feat(control-tower): auto register OU after manifest changes
- feat(control-tower): stop enrolling accounts with Service Catalog
- feat(control-tower): support auto account enrollment
- feat(guardduty): added support for S3 Malware Protection
- feat(install): skip account id lookup for prepare
- feat(networking): add multicast support for transit gateways
- feat(networking): add optional SG referencing to TGW
- feat(networking): added support for AWS Managed Rule Groups for AWS Network Firewall
- feat(networking): add support for transit gateway flow logs
- feat(pipeline): replace codestar notification with EventBridge and SNS
- feat(security-hub): added support for AWS Security Hub automation rules

### Fixed

- fix(asea): delete outputs with vpc endpoint references
- fix(asea): fix sts assume role error with opt-in regions
- fix(config): disable cw log for initial config
- fix(config): disable identity center for initial config
- fix(config): disable identity center for pipeline env
- fix(config): include directive in prepare stack
- fix(container): add cert path for aws sdk, nodejs calls
- fix(container): prevent qualifier to be aws or ssm
- fix(control-tower): allow setup landing zone with existing org account
- fix(control-tower): remove organization validation for sso
- fix(control-tower): update detected for disabled centralized logging or config logging
- fix(installer-container): detect ECS task failures by checking container exit code
- fix(installer-container): do not allow ssm reserved prefix in qualifier
- fix(metadata): lookup ous by latest commit
- fix(networking): add cfn depends on for ipam pools
- fix(networking): adjust logic for nlb ip address role creation
- fix(networking): fix share-subnet-tags custom Resource removes tags not managed by the accelerator
- fix(schema): use interface type not class in global config, add test
- fix(scp): quarantine policy pagination
- fix(securityhub): fix invalid input exception on batch enabled standards call
- fix(ssm): apply tags to cross account ssm params
- fix(ssm): missing iam policy for put same account ssm param
- fix(sts): add endpoint for eusc
- fix(tagging): non config dependent stacks are missing accelerator tags
- fix(v2-networking): reorder VPC stack dependencies to create subnet before security groups

### Changed

- chore(installer): update deletion policy of some resources to RetainExceptOnCreate
- chore(kms): update KMS key descriptions
- chore(networking): add precheck for TGW multicast protection
- chore(networking): update vpc route53 resolver configuration links
- chore: add documentation for container deployment
- chore: update dependency resolutions to remediate CVE findings

## [1.14.5] - 2026-02-25

### Fixed

- fix(installer): updated template output bucket for govCloud account vending product
- fix(v2-stacks): fix security group behaviors in network-associations stack for v2 sgs

### Changed 

- chore(documentation): update !include documentation with samples
- chore(dependencies): fix fast-xml-parser dependency issue, tar, and ajv

## [1.14.4] - 2026-02-19

### Added

- feat(github): add configuration for github dependabot security scans

### Changed 

- chore: upgrade mkdocs-material to 9.5.32 (security fix for XSS)

## [1.14.3] - 2026-02-09

### Fixed

- fix(pre-reqs): remove checks for concurrency
- fix(stack-policy): adds retries

### Changed

- chore(control-tower): upgrade default control tower version to 4.0
- chore: set default nodejs version to 22 
- chore: updated dependencies tar, lodash and diff

## [1.14.2] - 2025-12-19

### Added

- feat(networking): batch lookup tgw attachment id

### Fixed

- fix(asea): don't fail on tgw route lookup
- fix(container): add accelerator stage on prepare stage for modules
- fix(controltower): allow for values to be undefined in lz details
- fix(controltower): remove unnecessary validation
- fix(controltower): update module run order in prepare stage
- fix(documentation): fix user guide links
- fix(guardduty): enable features when new account is added
- fix(guardduty): update partition in role
- fix(networking): describe tgw attach role already exists
- fix(networking): remove excessive ssm cfn parameters from vpc-endpoints stack
- fix(prerequisites): skip suspended accounts in ignored OUs
- fix(ssm): fixed session manager log group permissions

### Changed

- chore(typedocs): enriched security-config TypeDoc with added context and clarity
- chore(typedocs): enriched global-config TypeDoc with added context and clarity
- chore(typedocs): enriched iam-config TypeDoc with added context and clarity
- chore(typedocs): enriched organizations-config TypeDoc with added context and clarity
- chore(typedocs): simplified Typedocs for improved readability and enriched accounts-config
- chore(typedocs): enriched common types in Typedocs

## [1.14.1] - 2025-11-26

### Fixed

- fix(budgets): remove trailing slash in path
- fix(networking): added lookup for tgw attachments using v2 stacks in govcloud
- fix(typedocs): updated basePath for compatibility with latest version

## [1.14.0] - 2025-11-24

### Added

- feat(cloudwatch): add config for cloud watch metric filter default value
- feat(config): dynamic aws regions lookup
- feat(config): support include in yaml files
- feat(control-tower): add additional status logging
- feat(control-tower): add support of control tower 4.0
- feat(networking): add vpn connection ipv6 support
- feat(networking): enable ip targets
- feat(organizations): override default allowed scp attachment values
- feat(securityhub): add support for CIS AWS Foundations Benchmark v5.0.0
- feat(securityhub): add support for any future standard supported by securityhub
- feat(ssm): implement ssm document block public access at account level
- feat(toolkit): enable forceBootstrap with toolkit
- feat(uninstaller): add support for local config directories when uninstalling LZA

### Fixed

- fix(account): improve error handling for org account creation
- fix(asea): avoid re-processing custom resources deleted from ASEA stacks
- fix(asea): fix conditional to delete custom resources with old naming convention
- fix(cdk): fix external pipeline diagnostics
- fix(cdk): updated cdk from 2.158 to 2.1027, disabled telemetry by default
- fix(cdk): update customizations to use cdk dependency management
- fix(config): fix issue where accountIds were not be added to list, update pitr config for dynamodb tables
- fix(config): improve error logging in validation
- fix(control-tower): landing zone operation fails on cmk permission
- fix(control-tower): ou registration fails in CT with BadRequestException: Invalid request body
- fix(control-tower): update operation to maintain existing unchanged manifests properties
- fix(control-tower): upgrade check fails for missing configHubConfig object in manifest
- fix(dependencies): update glob package version
- fix(identity-center): removed deprecated filter option
- fix(logging): ignore failed CreateLogGroup event
- fix(logging): skipped tags for AWS::Lambda::EventSourceMapping resource in govcloud
- fix(metadata): add s3 read permissions for config artifact bucket to accelerator metadata lambda service role
- fix(metadata): changed ou lookups to only latest commit
- fix(modules): fixed external credentials for account alias module
- fix(modules): enable each module execution skip by environment variable
- fix(networking): delete default vpc in accounts without a vpc
- fix(networking): fix logic for nlb ip address role not provisioning
- fix(networking): fix vpc stack dependencies
- fix(networking): update lookup for tgw vpc attachment in govcloud
- fix(organizations): updated detachment logic to target policy based on the event only
- fix(pipeline): replace cdk s3 deploy with s3 api for s3 based config
- fix(pipeline): removed cdk bucket deploy for config that has s3 as source
- fix(prerequisites): updated service quota logic to continue if it encounters an error
- fix(s3): add s3ResourcePolicyAttachments for access log bucket
- fix(ssm): block public document sharing module fails to assume role in external pipeline account
- fix(ssm): preserve ssm runAsEnabled setting and runAsDefaultUser
- fix(tags): skip adding tags for events rule
- fix(utility): fix aws arn validation to support partitions other than commercial
- fix(validation): allow top-level domains in route53 resolver rules
- fix(validation): updated regex validation for Route53 Resolver Rule DNS to pass TLD
- fix: make email comparison case-insensitive in account validation

### Changed

- chore(cloudtrail): add documentation for cloudtrail data events behavior
- chore(cdk): upgrade aws-cdk-lib and migrate stack management to toolkit-lib
- chore(package): removes dependency of fs package
- chore(package): upgrade lerna, nx, axios, eslint*, prettier packages
- chore(pipeline): accelerator package version error obscures validation errors
- chore(prerequisites): update lambda concurrency threshold
- chore: add securityHub disable documentation
- chore: changed tests to use vi-test instead of ts-jest
- chore: removed AWS JS SDK V2 dependency
- chore: update Config file to remove inaccessible link
- chore: update documentation for controlTower controls
- chore: update imports to reduce size of @aws-accelerator/constructs-aws-route53-associate-hosted-zones

## [1.13.1] - 2025-10-01

### Fixed

- fix(asea): fix lambda role replacement for asea functions
- fix(asea): remove deprecated asea phase5 lambdas
- fix(config-service): create service linked role when orgs only [#834](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/834) [#857](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/857)
- fix(macie): allow undefined value for excluded regions
- fix(metadata): missing s3 read permissions on accelerator metadata lambda role [#864](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/864)
- fix(networking): fix rql resource from being recreated
- fix(networking): reverts bug disabling private dns for vpc interface endpoints
- fix(organizations): don't add existing accounts to org account creation
- fix(pipeline): add missing environment variable for validation
- fix(stack-policy): fix error on new account creation
- fix(validation): added partition env var to pipeline
- fix(validation): add validation for imported access log bucket name

### Changed

- chore(configs): update sample configurations to lza universal config
- chore(control-tower): updated default access logs retention to 365 days
- chore(docs): add v2 mkdoc navigation
- chore(docs): update documentation for maxPasswordAge
- chore(docs): update service quota documentation
- chore(docs): update security hub findings and universal configuration reference
- chore(logging): updated default cloudwatch log retention to 1 year
- Revert "fix(validation): query log without r53 resolver configured" [#876](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/876)

## [1.13.0] - 2025-08-29

### Added

- feat(accelerator-metadata): add support for using codeconnection source with accelerator metadata [#756](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/756)
- feat(accounts): add account cleanup for config ddb table [#202](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/202)
- feat(iam): add support for aws root user credentials and session management
- feat(logging): add aggregation of cloudwatch logs in additional partitions
- feat(networking): add support for DoH and DoH-FIPS protocols for route53 resolver endpoints
- feat(networking): add support for icmp nacl rules
- feat(organizations): add support for declarative policies [#664](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/664)
- feat(organizations): add support for resource control policies [#642](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/642)
- feat(regions): add support for ap-east-2 region Taipei and ap-southeast-7 Thailand
- feat(regions): add support for the mx-central-1 Mexico (Central) opt-in region
- feat(replacements): added support for StringList replacements and updated loading behavior [#607](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/607) and [#683](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/683)
- feat(securityHub): added PCI DSS v4.0.1 and AWS Resource Tagging Standard v1.0.0 standards [#763](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/763) and [#744](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/744)
- feat(stack-policy): add support for stack policy to safeguard infrastructure deployed by LZA

### Fixed

- fix(access-analyzer): create access analyzer in all enabled regions
- fix(accelerator-metadata): fixed installer stack lookup
- fix(asea): added resource handler for tgw peering attachments
- fix(asea): don't fail on private hosted zones when multiple vpc endpoints of the same type are present on different vpc's
- fix(asea): fix route53 query logging stack failures during upgrade
- fix(asea): handle several asea vpc naming issues
- fix(asea): lookup tgw attachments using asea vpc names
- fix(aspects): update CDK aspect to use lza default node version for custom resource Lambda functions by default [#761](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/761)
- fix(bootstrap): lookup data with query command
- fix(config): ISnsConfig functionality for snsTopics property [#700](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/700)
- fix(diff): print output before approval [#723](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/723)
- fix(documentation): fixed documentation for acceleratorMetadata [#498](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/498)
- fix(kms): fix policy condition error
- fix(logging): check for error in CreateLogGroup API
- fix(lookup): filter out query with commitId
- fix(macie): update macie custom resource policy statement to correct error preventing creation of service linked role
- fix(networking): add ipam allocation to existing vpc
- fix(networking): allow the creation of iam vpc interface endpoints
- fix(networking): fix ipam scope lookup on shared pool
- fix(networking): load balancer metadata lookup key name
- fix(networking): remove duplicate roles
- fix(networking): subnet route table association lookup and creation
- fix(pipeline): move account alias module run after account creation [#782](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/782)
- fix(pipeline): update iam policy for github token change lambda to allow pipeline update [#739](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/739)
- fix(pre-approval): add wrapper around deployment
- fix(sample-config): extend preventative measures to roles
- fix(security-audit): sns topic for controltower notifications
- fix(securityhub): by default only send HIGH and CRITICAL SecurityHub events to CloudWatch. If other events are needed in CloudWatch update configuration
- fix(ssm): fix idempotent deletion of SSM parameter
- fix(tagging): fix tagging for custom resource providers
- fix(test): fix all enabled configuration
- fix(validation): allow the replacements that start with the string 'resolve' [#781](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/781)
- fix(validation): allow wildcard tld in config validator for nfw rules

### Changed

- chore(accelerator): update sdk v3
- chore(acm): update sdk v3
- chore(active-directory): update sdk v3
- chore(audit-manager): update sdk v3
- chore(bootstrap): added termination protection for CDKToolkit stack
- chore(constructs): directconnect constructs update sdk v3
- chore(deployment): integrate module runner for network refactor
- chore(docs): adding securityhub findings info for kinesis.3
- chore(docs): update cloudwatch log group retention setting documentation
- chore(docs): add v2 stack documentation
- chore(docs): document the process of adding a new region
- chore(docs): update readme with code protection description
- chore(dcs): added outposts documentation and validation

## [1.12.6] - 2025-08-28

### Fixed

- fix(asea): create tgw association asea resource without propagation
- fix(asea): fix tgw route lookup with vpc name
- fix(asea): lookup vpc endpoints using asea names and vpc
- fix(asea): remove underscores from logical id lookup

## [1.12.5] - 2025-07-22

### Fixed

- fix(kms): fix policy condition error

## [1.12.4] - 2025-07-21

### Fixed

- fix(asea): lookup tgw attachments using asea vpc names
- fix(logging): add permissions to cloudwatch log creation for kms association
- fix(networking): remove duplicates for gateway loadbalancer endpoints

## [1.12.3] - 2025-06-11

### Added

- feat(control-tower): allow expanded set of ct control identifiers [#387](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/387)

### Fixed

- fix(asea): udp security group ingress rule using incorrect port definition
- fix(cloudwatch): added skip bulk updates for custom resource
- fix(sample-config): removed dash to extend preventative measures to roles
- fix(sqs): add cfn nag rules
- fix(ssm): analyze account input in share document

## [1.12.2] - 2025-05-20

### Added

- feat(region): add support for mx-central-1 region
- feat(securityhub): added PCI DSS v4.0.1 and AWS Resource Tagging Standard v1.0.0 standards

### Fixed

- fix(accelerator-metadata): fix accelerator metadata installerStackName
- fix(asea): fix tgw associations
- fix(asea): add tgw peering attachment handlers
- fix(asea): rql association lookup failure for asea upgraded environments
- fix(asea): updates to the handling of duplicate vpc names
- fix(aspects): update CDK aspect to use lza default node version for custom resource Lambda functions by default [#761](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/761)
- fix(network): networkVpcStack fails on Custom::DeleteDefaultVpc resource after SDK v3 update in v1.12.0
- fix(pipeline): correct usage for qualifier in diffBucket url for external deployment
- fix(tagging): fix tagging for custom resource providers

### Changed

- chore(installer): updated qualifier parameter description

## [1.12.1] - 2025-04-08

### Fixed

- fix(accounts): account creation fails for organizations-only environment
- fix(logging): gracefully handle AWS InvalidParameterException for AWS Reserved
- fix(networking): cidr block order validation is causing the Prepare stack to fail

### Changed

- chore(build): remove --target argument for esbuild
- chore(networking): remove partition checks for useCentralEndpoints
- chore(nodejs): update CodeBuild to use NodeJS 20 and make runtime configurable
- chore(nodejs): centralize where nodejs version is stored
- docs(typedocs): fix typos in IGuardDutyConfig documentation
- docs(user-guide): updated path to typedocs, fixed controlTower

## [1.12.0] - 2025-04-02

### Added

- feat(account): added account alias management
- feat(config-service): add flag to create and use service-linked role
- feat(control-tower): add validation of status for ControlTower
- feat(customizations): added ability to skip creation of stackset execution roles
- feat(guardduty): added support for malware protection, RDS, lambda and additional EKS options
- feat(kinesis): allow customization of retention, streaming mode and shard count
- feat(logging): add ability to dynamically partition cloudwatch logs by account id
- feat(logging): allow users to customize lambda processor for firehose
- feat(logging): cloudwatch logs account setting for subscription filter
- feat(networking): add bgp auth key to direct connect vif
- feat(uninstallation): ignore accounts scheduled for closure

### Fixed

- fix(accelerator-metadata): fixed environment variables for metadata lambda
- fix(asea): failure in network association stack with security groups associated with RAM shared subnets/vpc
- fix(asea): fixed mapping upload logic to use lza enabled regions and accounts
- fix(auditmanager): fix delegated admin account custom resource
- fix(config-service): create service linked role for config, removed custom created role
- fix(documentation): removed the versioned typedocs linked in the mkdocs
- fix(iam): vpc peering role trust policy prevent cdk execution role from assuming it
- fix(kinesis): retain defaults when no input is provided
- fix(kms): changed cwl cmk condition
- fix(logging): log group destination arn is invalid
- fix(logging): take replacementdestinationarn into account when calculating number of log subscriptions
- fix(logging): updated putSubscriptionFilters permissions for kms
- fix(macie): add special macie principal to bucket policy for opt-in regions
- fix(networking): fix same account cross region vpc peering route table not found
- fix(networking): fixed hosted zones for sagemaker vpc endpoints
- fix(networking): fixed lookup failure on eni 0 when adding new routes for FW
- fix(networking): fixed transit gateway peering attachment static route for same account and region
- fix(networking): only create resolver query logs in accounts and regions defined in configuration
- fix(organizations): add missing permission to custom resource for policy deletion
- fix(service-quota): fix region logic that provisioned service limit for home region even if not specified

### Changed

- chore: added yarn resolution for transitive dependencies
- chore(docs): add mkdocs preventative control section
- chore(ec2): update sdk v3
- chore(identity-center): update sdk v3
- chore(macie and kms): update sdk v3
- chore(module): configure lza module foundation framework
- chore(module): rename module parameter and dry run response
- chore(networking): use SDK v3 for direct connect gateway custom resource
- chore(organizations): update sdk v3
- chore(ram): update sdk v3
- chore(route53): update sdk v3
- chore(runtime): updated node runtime to node 20
- chore(sample-config): add s3 object level and additional network controls
- chore(sample-config): add vpc route table route preventative controls in sample config
- chore(s3): update sdk v3
- chore(securityhub): update sdk v3
- chore(security): upgrade esbuild version to 0.25.0
- docs(ecr): ecr.5 findings in the security hub

## [1.11.2] - 2025-02-17

### Added

- feat(backoff): added ability to configure number of retries and starting backoff

### Fixed

- fix(asea): batch s3 mapping writes
- fix(config): remove deprecated field
- fix(config): fix sagemaker runtime feature store in all enabled
- fix(eventbus): add service linked roles to policy condition
- fix(logging): removed wildcard from central log bucket for management access role
- fix(networking): fixed hosted zones for sagemaker vpc endpoints
- fix(networking): fix asn property type in create dx gateway lambda

### Changed

- chore(security): fix CVE-2022-29526 in esbuild
- chore(security): fix execa GMS-2020-2 vulnerability

## [1.11.1] - 2025-01-24

### Fixed

- fix(asea): use only accounts from accounts config to write mapping
- fix(asea): error in network association stack security groups associated with RAM shared subnets/vpc
- fix(config): fixing default behavior for Managed Config Rule scopes
- fix(constructs): service linked role missing permissions
- fix(kms): changed cwl cmk condition
- fix(networking): fixed lookup failure on eni 0 when adding new routes for FW
- fix(orgs): update partition support
- fix(throttle): reduced max number of retry attempts to 7

### Changed

- chore: added yarn resolution for cross-spawn dependency

## [1.11.0] - 2024-12-11

### Added

- feat: add eks-auth endpoints to hosted-zone
- feat(customizations): add feature to set custom admin and execution roles for custom stacksets
- feat(customizations): add operational preferences support or stacksets customization
- feat(doc): add package dependency section in typedoc
- feat(eventbus): add support for default event bus resource policy
- feat(iam): create IAM user without console access
- feat(lambda): add lambda runtime to the construct props and default to Node 18
- feat(logging): provide file extension to CloudWatch log replicated files in S3
- feat(networking): allows the option of specifying a network firewall policy arn
- feat(organizations): add support for chatbot policies
- feat(pipeline): add feature to parallelise synth and diff operations
- feat(pipeline): add feature to reuse synth for all deploy actions
- feat(pipeline): add feature to consolidate all diffs and generate URL for review in Review stage
- feat(pipeline): add feature to deploy LZA solution region by region
- feat(test): add api assertion to integration testing
- feat(validation): validating that order of CIDRs is not changed

### Fixed

- fix: added missing imports to test file
- fix: Disable management events for Lambda & S3 Cloudtrail event selectors
- fix: hosted zone DNS for Sagemaker VPC Endpoints
- fix: updated GitHub action target
- fix(account): remove partition checks for account creation in prepare stack
- fix(assets): add local account for ssm parameters to assets policy
- fix(build): fixing naming scheme of installer templates
- fix(config): adjust all-enabled config for asset bucket name
- fix(config/validation): make account email comparisons case insensitive
- fix(config-service): only record global resources in home region
- fix(config-service): exclude global resources from recorder except in home region
- fix(control-tower): update landingzone fails for non-default security ou name
- fix(docs): change macie api version
- fix(globalConfig): provide required permissions for subscriptions
- fix(iam): add supported partition for service linked roles
- fix(identity-center): checks if a user or group exists when building assignments
- fix(installer): fix management account bootstrap failed when using external pipeline
- fix(installer): management account bootstrap failed when using external pipeline
- fix(logging): add log stream arn for SubscriptionFilterRole IAM Policy
- fix(logging): fixed permissions on custom resource for when cloudwatch encryption is enabled in global-config
- fix(logging): incorrect managed policy for imported elb access log bucket
- fix(logging): updated kms key for imported asset bucket
- fix(macie): unable to publish sensitive data findings to security hub
- fix(networking): add conditions to trust policy for DescribeTgwAttach IAM Role
- fix(networking): add conditions to trust policy for VpcPeering IAM Role
- fix(networking): fixes ssm parameter name format
- fix(networking): trust policy for tgw peering multiple acceptors to single requestor account
- fix(organizations): create ou's in all partitions with exceptions
- fix(resolver): correctly identify custom domain list filename
- fix(s3): imported elb bucket policy attachment failed
- fix(testing): moves synthethic value form all-enabled to snapshot-only tests
- fix(uninstaller): correct syntax for debug log
- fix(validation): make case insensitive comparisons when validating email addresses
- fix(warning): removes unreachable code that results in warning
- fix(config/validation): make account email comparisons case insensitive

### Changed

- chore: bump version to v1.11.0
- chore: change viperscan from cli to wget
- chore(all-enabled): remove s3 resource policy attachment property from elb import bucket
- chore(cli): modify cli signature
- chore(documentation): create lza module documentation
- chore(modules): add config parsing module lza-config
- chore(modules): add aws-lza package for ct module and lza cli
- chore(test): updated tests for stack creation
- chore(template): added MR template
- chore(testing): moves construction of stacks from test bootstrap into test run

### Configuration Changes

- chore(cn): remove cn sample configuration directory
- chore(sample-config): add kms key disable rotation prevention control in sample config
- chore(sample-config): add kms delete policy to scp in sample config
- chore(sample-config): add transit gateway and ram share protection in sample config
- chore(sample-config): externalize healthcare configurations

## [1.10.1] - 2024-11-18

### Fixed

- fix(metadata): accelerator metadata lambda times out without error
- fix(docs): resolve broken links in mkdocs
- fix(route53): fix hosted zone DNS for Sagemaker VPC Endpoints
- fix(route53): fix hosted zone DNS for EKS-Auth VPC Endpoints
- fix(pipeline): bootstrap stage failed silently
- fix(organizations): fix enabled controls cfn throttling

## [1.10.0] - 2024-10-16

### Added

- feat(networking): add support for TLS1.3 security policy for ALB and NLB listener
- feat(performance): changed transpiler to swc
- feat(pipeline): add codeconnection as configuration source
- feat(regions): add support for the ap-southeast-5 opt-in region
- feat(regions): add feature to enable opt-in regions programmatically
- feat(s3): add error handling and validation for s3 config
- feat(s3): add feature flag parameter use-s3-source for S3 as LZA source code location
- feat(stacksets): added support for dependencies between stacksets
- feat(uninstaller): deleted s3 repo in uninstaller
- feat(yarn): add ability to use .yarnrc to use custom package registry and ca-certs

### Fixed

- fix(bootstrap): batched bootstrap checks
- fix(control-tower): skip existing ct identifier check when ct is not enabled
- fix(control-tower): updated boolean logic to get LZ identifier
- fix(custom-stacks): loaded replacement values during custom stack deployment
- fix(diff): parse error during diff
- fix(firewalls): fix firewall owner lookup when deployed in shared VPC
- fix(iam): add cdk feature flag to minimize iam policy
- fix(iam): use same form of service principal in all partitions: <service>.amazonaws.com
- fix(logs): refactored NewCloudWatchLogEvent to ignore LZA-managed log groups
- fix(metadata): fixed config file writes with codecommit
- fix(organizations): failure when 5 SCPs with allow-list strategy option is defined
- fix(organizations): update organizations module to handle nested ou's correctly
- fix(prerequisites): checks forces child accounts to have CodeBuild parallel executions
- fix(replacements): accel_lookup variable not getting replaced for all the occurrences
- fix(s3): fix s3 bucket name constructs for imported buckets
- fix(s3): fixed issue where s3 bucket as source did not support a KMS-encrypted bucket
- fix(s3): default asset bucket name to home region
- fix(s3): add methods to construct imported bucket
- fix(ssm): updated session manager role to allow kms permissions in all enabled regions
- fix(validation): configuration validation failure when SecurityHub was enabled with Control Tower
- fix(uninstaller): include deletion of IdentityCenter and ResourcePolicyEnforcement stacks

### Changed

- chore: remove cdk 2.148.0 dependencies
- chore: suppress node warnings on synth
- chore: update typedoc to v0.26.7
- chore: updated cdk version
- chore: updated deps @types/jest v29.5.12 aws-sdk v3.637.0
- chore: upgrade aws sdk to v2.1691.0
- chore: upgrade lerna to v8.1.8
- chore(cfn-nag): added suppressions
- chore(documentation): add security.md file to repo
- chore(documentation): added json-schema page
- chore(documentation): update config.md Control Tower OU guidance
- chore(documentation): updating typedoc for vpc cidrs to include caveat about cidr list
- chore(installer): added clarification to CF template
- chore(lambda): remove debug console log statements
- chore(modules): renamed modules to lza-modules
- chore(organizations): use global region in AWS Organizations client
- chore(regions): update global region map
- chore(sample-config): add iam user create prevention control in sample config
- chore(sample-config): add kms modification protection to preventative controls in sample config
- chore(sample-config): add disable import findings integration to scp
- chore(sample-config): update s3 service control policy
- chore(sts): updated sts endpoints
- chore(uninstaller): improved performance for deployments with many regions
- chore(validation): extending validation on ENI lookups to allow for \_ character

## [1.9.2] - 2024-08-26

### Fixed

- fix(control-tower): skip existing ct identifier check when ct is not enabled
- fix(metadata): fixed config file writes with codecommit
- fix(validation): configuration validation failure when SecurityHub was enabled with Control Tower

### Changed

- chore: add security.md file to repo

## [1.9.1] - 2024-08-09

### Changed

- chore: upgrade github action to node20

### Configuration Changes

- chore(lza-sample-config): enhance SCP statements for invocation of Lambda functions

## [1.9.0] - 2024-07-25

### Added

- feat(s3): added use of S3 as a configuration repository location
- feat(network): allow Route53 resolver endpoints and query logging to be defined in the VPC object.
- feat(control-tower): integrate lz management and lz baseline api
- feat(control-tower) integrate lz management and baseline api for external account deployment
- feat(control-tower): lz management api gov cloud support
- feat(control-tower): add global region into the Control Tower governed region list
- feat(logging): add cloudwatch log group data protection policy
- feat(securityhub): allow custom cloudwatch log group for events

### Fixed

- fix(bootstrap): Failed to publish asset when cdkOptions.centralizeBuckets: true
- fix(control-tower): add validation to check incorrect landing zone version in global config
- fix(control-tower): new lza installation overrides existing control tower settings
- fix(organizations): unable to create ou with same name under different parent
- fix(organization): ou baseline operation should be skipped when Control Tower is not enabled

### Changed

- chore: add commitlint to precommit hook
- chore: upgrade cdk to 2.148.0
- chore: bump cdk bootstrap to 20
- chore(documentation): update opt-in region requirement for Control Tower deployment
- chore(documentation): update merge request template to add unit test information
- chore(test): update all-enabled custom config rule lambda python version

## [1.8.1] - 2024-07-03

### Fixed

- fix(networking): Fix undefined condition for transitGatewayCidrBlocks property for Transit Gateway.
- bug(pipeline): Suppress mapping bucket results from build log
- fix(pipeline): "find: ‘./cdk.out’: No such file or directory" error in diff stage
- fix(config): update global config cdkoptions and control tower settings
- fix(security-hub): Fixed SecurityHub error "exceeds maximum number of members can be created in a single request"

## [1.8.0] - 2024-06-28

### Added

- feat(networking): Add transit gateway static CIDR blocks and Transit Gateway Connect attachments
- feat(autoScalingGroup): Add option to set maxInstanceLifetime property for AutoScalingGroups
- feat(securityHub): Allow SecurityHub to be enabled when AwsConfig is enabled with deploymentTargets option
- feat(customizations): Add option to set maxInstanceLifetime property for AutoScalingGroups

### Changed

- chore(github): added automated testing to GitHub repo for external PRs
- chore(networking): update function signatures for vpc resources in network vpc stack

### Fixed

- fix(organizations): throttling on ListAccounts call
- fix(control-tower): The baseline 'AWSControlTowerBaseline' cannot be enabled on renamed OUs
- fix(control-tower): change organizations module execution condition
- fix(diff): "Unexpected end of JSON input" error closes [#497](https://github.com/awslabs/landing-zone-accelerator-on-aws/issues/497)
- fix(configrule): Update config rule remediation validation when using KMSMasterKey replacement value
- fix(construct): LZA fails with AWS::Logs::LogGroup already exists

## [1.7.1] - 2024-06-14

### Added

- feat(security-hub): enable cisv3 standard

### Fixed

- fix(logging): CreateServiceLinkedRole fails with LogGroup already exists
- fix(organizations): Update number of retries when using SDKV3 retry strategy
- fix(replacements): add check for undefined accountName

## [1.7.0] - 2024-05-31

### Added

- feat(control-tower): integrate lz management api
- feat(control-tower): integrate lz baseline api
- feat(control-tower): add global region into the Control Tower governed region list
- feat(network): add IPv6 support for DHCP options sets
- feat(network): Provide static IPv6 support for VPC and Subnets
- feat(network): extend IPv6 support to VPC peering, ENI, and TGW static routes
- feat(network): support vpc peering for vpcs created by vpcTemplates
- feat(network): add resolver config to vpc object
- feat(network): add tag property for interface endpoints
- feat(network): add route53 query logging and resolver endpoint handlers
- feat(logging): wildcards in dynamic partitioning
- feat(logging): add cloudwatch log group data protection policy
- feat(ssm): add targetType to documents
- feat(config): update to use json schema
- feat(replacements): add support for ACCOUNT_NAME in user data
- feat(pipeline): move assets to local directory
- feat(pipeline): validate accelerator version in build stage
- feat(regions): add ca-west-1 support
- feat(securityhub): add custom cloudwatch log group for security hub
- feat(iam): allow IAM Principal Arn as well as externalId for trust policy with IAM Roles
- feat(config): added deploymentTargets for awsConfig
- feat(guardduty): added deploymentTargets for GuardDuty

### Changed

- chore(lambda): upgrade to node18 runtime
- chore(sdkv3): remove references to aws-lambda
- chore(sdkv3): remove aws-lambda reference in batch enable standards
- chore(package): tree shake util import to reduce package size
- chore(docs): added docs for local zone subnet creation

### Fixed

- fix(replacements): retrieve mgmt credentials during every config validation
- fix(replacements): throw error for undefined replacement
- fix(replacements): updated logic for ignored replacements
- fix(replacements): updated validation pattern
- fix(replacements): updated EmailAddress type to support replacement strings
- fix(route53): revert getHostedZoneNameForService changes
- fix(identity-center): address identity center resource metadata lookup resources
- fix(identity-center): added permission to create assignments for mgmt
- fix(identity-center): removed custom resource for SSM parameters
- fix(diagnostic-pack): assume role name prefix for external deployment
- fix(logging): refactored logging of Security Hub events
- fix(diff): customizations template lookup
- fix(diff): dependent stack lookup
- fix(diff): added error logging to detect file diff errors
- fix(applications): only lookup shared subnet ids for apps in shared vpcs
- fix(toolkit): fixed deployment behavior for non-customization stage
- fix(toolkit): change asset copy files to syn
- fix(toolkit): move asset processing into main
- fix(organizations): unable to create ou with same name under different parent
- fix(organizations): delete policies based on event
- fix(organizations): Resolve issue where policies are not being updated
- fix(pipeline): send UUID on exception of central logs bucket kms key
- fix(config): Update SSM automation document match string
- fix(config): validate regions in customizations
- fix(service-quotas): check existing limit before request
- fix(idc): explicitly set management account for CDK env
- fix(move-accounts): retry strategy and increase timeout
- fix(alb): Update target types to include lambda
- fix(validation): check for duplicate emails in accounts-config
- fix(validation) Update KMS key lookup validation in security-config

### Configuration Changes

- chore(sample-config): remove breakglass user from the sample configurations
- chore(sample-config): add alerting for breakglass user account usage

## [1.6.4] - 2024-05-23

### Added

- feat(validation): add option to skip scp validation during prepare stage

### Fixed

- fix(toolkit): move custom stack queue out of toolkit

## [1.6.3] - 2024-05-09

### Fixed

- fix(organizations): ignore deletion for policies that do not exist
- fix(organizations): resolve issue where existing policies were not being updated

## [1.6.2] - 2024-03-27

### Fixed

- fix(replacements): throw error for undefined replacements
- fix(diff): dependent CloudFormation stacks not included in diff review stage
- fix(diff): customizations templates are not included in diff review stage
- fix(networking): ca-central-1 physical AZ subnet incorrect
- fix: metadata updates should execute on pipeline completion

### Changed

- chore(documentation): improvements to installation.md

## [1.6.1] - 2024-02-21

### Fixed

- fix(docs): resolve broken links to appropriate pages
- fix(networking): resolve duplicate construct error for endpoint security groups
- fix(networking): Fix Canada region physical AZ Subnet lookup
- fix(docs): broken links in documentation
- fix(route53): associate hosted zones timeout

### Changed

- chore(diagnostics-pack): cleanup

## [1.6.0] - 2024-01-10

### Added

- feat(budgets): Budget notifications accept array of email addresses
- feat(cloudwatch): provide the ability to use CloudWatch service key for LogGroup encryption
- feat(config-service): allow reference of public ssm documents
- feat(customizations): Enhance custom applications to deploy in shared VPC
- feat(firewalls): load firewall configuration from directory and support secret replacement
- feat(lambda): Allow option to use service key for AWS Lambda function environment variables encryption
- feat(networking): add support for targeting network interfaces
- feat(pipeline): use v2 tokens for sts
- feat(regions) Add il-central-1 region
- feat(replacements): added check for commented out replacements-config.yaml
- feat(replacements): extend dynamic parameter lookups
- feat(resource-policies): Support additional AWS services in resource based policies
- feat(s3): make the creation of access log buckets and S3 encryption CMK optional
- feat(ssm): add aggregated ssm region policy construct
- feat(support): add Diagnostic Pack support
- feat(validation): adds configuration validation for cmk replacement in the AWS config remediation lambda.
- feat(validation): add option to skip static validation

### Changed

- chore(documentation): added SBOM instructions to FAQ
- chore(documentation): added Architecture and Design Philosophy section to DEVELOPING.md
- chore(documentation): Update security hub cis 1.4.0 control examples
- chore(esbuild): update build target from node16 to node18
- enhancement(ebs): Add deployment targets to ebs encryption options
- enhancement(iam): added prefix condition to trust policies
- enhancement(logging): Add validation for s3 resource policy attachments against public block access
- enhancement(networking): allow ability to define static replacements for EC2 firewall configurations
- enhancement(networking): allow ability to deploy EC2 firewall in RAM shared VPC account
- enhancement(pipeline): optimize CodeBuild memory for over 1000 stacks
- enhancement(validation): Managed active directory secret config account validation

### Fixed

- fix(aspects): saml lookup for console login to non-standard partitions fails
- fix(budget): sns topic arn for budgets notifications
- fix(config-service): modify public ssm document name validation
- fix(guardduty): export findings frequency and exclude region settings for protections are ignored
- fix(iam): update the iam role for systems manager
- fix(logging): refactored CloudWatch Log exclusion filter to use regex
- fix(networking): Allow for Target Groups with type IP to be created within VPC without targets specified
- fix(networking): added explicit dependency between vpc creation and deletion of default vpc
- fix(networking): create network interface route for firewall in shared vpc
- fix(networking): reverted role name to VpcPeeringRole
- fix(networking): share subnets with tags causes SSM parameter race condition
- fix(networking): add dependency between networkAssociations and GWLB stages
- fix(operations): account warming fails
- fix(organizations): enablePolicyType function blocks tag and backup policy creation in GovCloud
- fix(pipeline): consolidate customizations into single app
- fix(pipeline): exit pipeline upon synth failure
- fix(pipeline): evaluate limits before deploying workloads
- fix(scp): Catch PolicyNotAttachedException when SCP is allow-list strategy
- fix(scp): Add organization_enabled variable to revertSCP Lambda function
- fix(ssm): intermittent failure in OperationsStack, added missing dependency
- fix(toolkit): enforce runOrder for custom stacks in customizations stage
- fix(validation): allow OUs and accounts for MAD shares
- fix(validation): Fix max concurrent stacks validation
- fix(validation): Add validation on static parameters for policy templates
- fix(validation): validate kmsKey and subnet deployment targets

### Configuration Changes

- chore(aws-best-practices-tse-se): migrated to new GitHub repository
- chore(aws-best-practices-cccs-medium): migrated to new GitHub repository

## [1.5.2] - 2023-11-15

### Fixed

- fix(toolkit): enforce runOrder for custom stacks in customizations stage
- fix(aspects): saml lookup for console login to non-standard partitions fails
- fix(pipeline): exit pipeline upon synth failure
- fix(pipeline): consolidate customizations into single app

### Changed

- chore: update libs per audit findings

### Configuration Changes

- chore: migrate cccs and tse-se configuration

## [1.5.1] - 2023-10-19

### Fixed

- fix(iam): Security_Resource stack failure to assume role into suspended and un-enrolled account
- fix(identity-center): operation stack AcceleratorLambdaKey construct already exists
- fix(customizations): Could not load credentials from any providers

## [1.5.0] - 2023-10-05

### Added

- feat(backup) add Backup vault policy
- feat(config): allow users to set stack concurrency
- feat(config) M2131 WAF logging enabled
- feat(control-tower): add control tower controls
- feat(identity-center): add IdentityCenter extended permission set and assignment
- feat(logging): enable non-accelerator subscription filter destination replacement
- feat(logging): move larger CloudWatch logs payloads back into kinesis stream for re-ingestion
- feat(networking): add ability to reference dynamic configuration file replacements and license files for EC2 firewalls
- feat(networking): add dynamic EC2 firewall site-to-site VPN connections and configuration replacements
- feat(networking): add exclude regions for default VPC
- feat(networking): allow gateway and interface endpoint service customizations
- feat(networking): Created Shared ALB and supporting resources (ACM, Target Groups)
- feat(replacements): support Policy Replacements in VPC Endpoint policies
- feat(s3): allow import of S3 buckets
- feat(s3): support lifecycle rules for given prefix
- feat(security-hub): allow customers to disable Security Hub CloudWatch logs
- feat(service-catalog): support service catalog product constraints
- feat(ssm): allow SSM replacements through replacements-config.yaml
- feat(ssm): allow creation of custom SSM parameters
- feat(tags): Support Customer Tags

### Changed

- enhancement(docs): add script to generate versioned TypeDocs
- enhancement(iam): make managed AD resolverRuleName property optional
- enhancement(networking): add ability to define advanced VPN tunnel configuration parameters
- enhancement(networking): add ability to dynamically reference same-VPC subnets as a route destination
- enhancement(networking): add ability to reference physical IDs for subnet availability zones and for Network Firewall endpoint lookups
- enhancement(networking): add AWSManagedAggregateThreatList to supported DNS firewall managed domain lists
- enhancement(pipeline): allow synth and deploy to write to stack specific directories
- enhancement(validation): Add config rule name validation
- enhancement(validation): add name uniqueness check for IAM policies and roles
- enhancement(validation): add validation for security delegated admin account
- chore(deps): bump semver to 7.5.2
- chore(deps): bump lerna to 7.2.0
- chore(deps): bump proxy-agent to 6.3.0
- chore(deps): bump aws-cdk to 2.93.0
- chore(docs): added instructions for validations and tests
- chore(docs): added documentation for excluded regions in audit manager
- chore(docs): document dynamic partitioning format in TypeDocs
- chore(docs): remove invalid targets for routeTableEntry
- chore(docs): update TransitGatewayAttachmentConfig docs to reflect subnet update behavior
- chore(docs): updated typedoc example for budget notifications
- chore(docs): update maxAggregationInterval to match appropriate unit
- chore(docs): VPC Flow Logs central logging method indicated service-native S3 logging
- chore(logging): add accelerator roles to central bucket policy
- chore(organizations): Moved getOrgId function to config
- chore(organizations): Removed Check for Tag and Backup policies in AWS GovCloud
- chore(test): update test pipeline lambda functions to Node.js 16 runtime
- chore(utils): moved chunkArray to utils
- chore(validation): Remove let from config validation
- chore: license file updates
- chore: refactor engine to reduce complexity
- chore: updated dependencies for aws-sdk

### Fixed

- fix(accelerator-prefix): accelerator prefix remains hardcoded in some constructs
- fix(accounts): allow Control Tower account enrollment in GovCloud
- fix(acm): Duplicate certificate imported on CR update
- fix(applications): allow launchTemplates without userData, remove securityGroup checks
- fix(audit-manager): excluded regions list ignored in security audit stack
- fix(bootstrap): synth large environments runs out of memory
- fix(cdk): fixed promise bug for parallel deployments
- fix(cloudwatch): log replication with exclusion times out
- fix(cloudwatch): Updated logic to deploy CW log groups to OUs
- fix(customizations): make security groups optional in launch templates
- fix(deployment) - Enforce IMDS v2 for Managed Active Directory controlling EC2 instance
- fix(guardduty): create guardduty prefix in s3 destination when prefix deleted by life cycle policy
- fix(guardduty): support account create and delete actions for more than 50 accounts
- fix(guardduty): Delete publishing destination when enabled is false
- fix(guardduty): Updated createMembers function to use SDKv3
- fix(iam): remove permissive runInstance from policy
- fix(iam): add IAM validation for roles, groups, users to Policies
- fix(iam): failed to assume role with static partition
- fix(iam): Added error handling for service linked role already existing
- fix(iam): update boundary control policy IAM get user actions
- fix(identity-center): incorrect sso regional endpoint
- fix(identity-center): fix api rate exceeded issue
- fix(limits): Allow service quota limits to be defined with regions
- fix(logging): change kms key lookup for central bucket
- fix(logging): fixed logging stack deployment order
- fix(logging): central log bucket cmk role exists when centralized logging changed
- fix(logging): enable CloudWatch logging on Firehose
- fix(logging): Add prefix creation for imported central log buckets
- fix(logging): add firehose records processor to exclusion list default
- fix(logging): compress logs within lambda and set firehose transform to uncompressed
- fix(MAD): Remove key pair from MAD instance
- fix(networking): duplicate construct error when creating GWLB endpoints in multiple VPCs under the same account
- fix(networking): fix underscore subnet names
- fix(networking): Transit gateway peering fails when multiple accepter tgw has multiple requester
- fix(networking): Fixed IPv6 validation for Prefix Lists
- fix(networking): incorrect private hosted zones created for interface endpoint services with specific API subdomains
- fix(networking): AZ not defined error when outpost subnet is configured
- fix(networking): fixed isTarget conditions for target groups
- fix(networking): update regional conditions for shared ALBs
- fix(networking): EC2 firewall config replacements incorrectly matches multiple variables on a single line
- fix(networking): EC2 firewall config replacements missing hostname lookup
- fix(organizations): load ou units asynchronously
- fix(pipeline): useManagementAccessRole optional
- fix(pipeline): time out in CodePipeline Review stage
- fix(pipeline): change assume role behavior on management account
- fix(pipeline): add nagSupression to firewall service linked role
- fix(pipeline): toolkit does not use prefix variable
- fix(replacements): Updated generatePolicyReplacements arguments to include organization id
- fix(roles): add UUID to service linked role to prevent accidental deletion
- fix(roles): make security audit stack partition aware
- fix(roles): add delay on service linked role creation
- fix(roles): create service linked role in custom resource
- fix(saml): SAML login is hardcoded
- fix(s3): access logs bucket external policy fix
- fix(scp): scpRevertChanges should use accelerator prefix
- fix(security): bring your own KMS key cannot reference service-linked roles in key policy file
- fix(security): Increased memory for GuardDuty custom resource
- fix(security): custom config rule discarding triggering resource types
- fix(ssm): PutSsmParameter upgrade from v1.3.x to v1.4.2+ fails
- fix(ssm): Added check to see if roles exist before policy attachment
- fix(sso): Added validation to flag permission set assignments created for management account
- fix(tagging): Accel-P tag is appropriately set on resources
- fix(uninstaller) detach customer policies prior to delete
- fix(validation): Add config rule name validation
- fix(validation): validate certificate deployment target
- fix(validation): undefined Config remediation target account name causes false positive
- fix(logging): incorrect managed policy for imported elb access log bucket

### Configuration Changes

- enhancement(aws-best-practices): Added README for Best Practices
- enhancement(aws-best-practices): Update Macie Permissions
- enhancement(aws-best-practices): apply SCPs to security OU
- enhancement(aws-best-practices-govcloud):update AWS GovCloud(US) configuration per FedRAMP assessment
- chore(education): migrate EDU sample configuration directory to external repository
- chore(elections): remove election sample directory
- chore(config): cccs/tse Config updates

## [1.4.3] - 2023-07-19

### Fixed

- fix(logging): cloudwatch logging, change log format in firehose to json
- fix(organizations): large OU organizations fail to load during prepare stage
- fix(networking): cannot provision new IPAM subnets when VPC has CIDRs from non-contiguous CIDR blocks
- fix(networking): Modify Transit Gateway resource lookup construct ids
- fix(validate-config): ValidateEnvironmentConfig improperly evaluates enrolled CT accounts as not enrolled

### Configuration Changes

- chore(aws-best-practices-tse-se): include granular billing SCP permission updates
- chore(aws-best-practices-cccs-medium): include granular billing SCP permission updates

## [1.4.2] - 2023-06-16

### Fixed

- fix(ssm): PutSsmParameters custom resource ignores new accounts
- chore(organizations): moved getOrganizationId to organizations-config
- fix(iam): service linked roles fail to create in multi-region deployment
- fix(validation): TGW route validation fails when prefixList deployment targets do not have excluded regions
- fix(validation): incorrectly configured security delegated admin account isn’t caught by validation
- fix(docs): README indicates S3 server access logs are replicated to central logs bucket

## [1.4.1] - 2023-05-18

### Fixed

- fix(route53): route53 resolver configuration depends on Network Firewall configuration
- fix(config): AWS Config recorder failure when enabled in new installation
- fix(installer): set default value for existing config repository parameters
- fix(networking): non-wildcard record missing in hosted zone for centralized S3 interface endpoints
- chore(bootstrap): update CDK version to 2.79.1
- chore(lambda): Increased memory size of custom resources

## [1.4.0] - 2023-05-03

### Added

- feat(config): Utilize existing AWS Config Service Delivery Channel
- feat(installer): Support custom prefix for LZA resources
- feat(logging) Add S3 prefix to Config Recorder delivery channel
- feat(networking): Added deploymentTargets property for prefix lists
- feat(networking): add ability to reference same-account IPAM subnets in Security Groups and NACLs
- feat(scp): Implement SCP allow-list strategy
- feat(security-config) Add ability to define CloudWatch Log Groups
- feat(security hub): allow definition of deploymentTargets for Security Hub standards
- feat(validation): verify no ignored OU accounts are included in accounts-config file

### Changed

- chore(app): Update AWS CDK version to 2.70.0
- chore(docs): adding optional flags and replacement warnings to SecurityConfig and NetworkConfig
- chore(network): network stack refactor to assist in development efforts
- enhancement(cdk): Configure CDK to use managementAccountAccessRole for all actions
- enhancement(logging): Reduce logging in firehose processor to optimize cost
- enhancement(networking): replicate Security Groups to Accounts with RAM shared subnets
- enhancement(network): make vpcFlowLogs property optional

### Fixed

- fix(accounts): methods used to retrieve Account IDs for Root OU targets return ignored accounts
- fix(bootstrap): Forced bootstrap update for non-centralized CDK buckets
- fix(budgets): unable to deploy AWS Budgets in Regions without vpc endpoint
- fix(ebs): EBS encryption policy references Account instead of Region
- fix(logging): remove nested looping for additional statements
- fix(networking): fix IPAM SSM lookup role name mismatch
- fix(networking): VPC-level ALBs and NLBs may reference incorrect logging bucket region
- fix(networking): replicating shared VPC/subnet tags to consumer account fails if sharing subnets from multiple owner accounts
- fix(networking): default VPCs are not deleted if the excludedAccounts property is not included
- fix(pipeline): Credential timeout for long running stages
- fix(sso): permission sets and assignments created outside of LZA cause pipeline failure
- chore(application-stack): refactor application stack to reduce complexity

### Configuration Changes

- feat(lza-sample-config-education): Added additional security-config controls
- feat(lza-sample-config-tse-se): Added AWS Control Tower installation instructions
- enhancement(lza-sample-config): Replace hard-coded management role in guardrail SCPs with a variable
- enhancement(lza-sample-config-cccs-medium): updated configuration to utilize accelerator prefix feature
- enhancement(lza-sample-config-tse-se): updated install instructions for GitHub personal access token

## [1.3.2] - 2023-03-02

### Changed

- enhancement(securityhub): enable nist 800-53 rev5 standard
- fix(network): allow -1:-1 port range in NACL config
- fix(validation): fix OU validation
- fix: conflicting logical id for org lookup in createIpamSsmRole

### Configuration Changes

- chore: update sample config to use nist 800-53 security hub standard

## [1.3.1] - 2023-02-28

### Added

- feat: add region support for me-central-1
- feat: add region support for ap-south-2, ap-southeast-3, ap-southeast-4
- feat: add region support for eu-central-2, eu-south-2
- feat(controltower): create up to 5 ControlTower accounts accounts concurrently
- feat(servicecatalog): add ability to define Service Catalog portfolios and products
- feat(servicecatalog): enable principal association with existing IAM resources
- feat(servicecatalog): add option to propagate principal associations for Service Catalog portfolios
- feat(servicecatalog): add support for AWS Identity Center (formerly SSO) principal associations with Service Catalog portfolios
- feat(installer): allow installer stack to use an existing config repository
- feat(network): remove default Security Group ingress and egress rules of VPC
- feat(network): elastic IP address allocation for NAT gateway
- feat(network): add support for referencing cross-account and cross-region subnets in network ACLs
- feat(iam): allow account lookups for IAM trust policies
- feat(identitycenter): add support for overriding delegated admin in Identity Center
- feat(account): add account warming
- feat(logs): add S3 prefixes for GuardDuty, Config and ELB
- feat(customizations): add capability to pass parameters to Stacks and StackSets
- feat(config): add support to enable config aggregation
- feat(docs): added FAQ

### Changed

- enhancement(network): add validation for route table names
- enhancement(network): GWLB VPC type and delegated admin account validation checks
- enhancement(network): add ability to define private NAT gateway connectivity type
- enhancement(network): modularize network validation classes
- enhancement(network): improve VPC validation
- enhancement(network): improve transitGateways validation
- enhancement(network): add validation for dhcpOptions and prefixLists
- enhancement(network): improve centralNetworkServices validation
- enhancement(network): update NFW config objects for enhanced error checking
- enhancement(network): allow specification of TGW attachment options in GovCloud
- enhancement(cloudformation): upload StackSet template as asset before deployment
- enhancement(builds): disable privileged mode in Code Build
- chore(logger): move logger to accelerator utils
- chore(logger): improved logger usage
- fix(app): throw error at app-level try/catch
- fix(installer): github token not properly updating in Code Pipeline
- fix(sts): assume role plugin uses regional sts endpoints
- fix(logging): use correct region for organization trail centralized logging
- fix(network): allow TGW route table associations/propagations for separate attachments to the same VPC
- fix(network): cannot create a STRICT_ORDER rule group when using rulesFile
- fix(network): ALB/NLB bucket region correction for accessLogs
- fix(network): fix cross-account nacl entry construct name
- fix(network): fix IPAM CIDR Role
- fix(network): fix security group enum typo from MYSQL to MSSQL
- fix(network): VPC using IPAM not creating cross-region
- fix(network): S2S VPN resource reference fails in GovCloud
- fix(network): inter-region tgw peering unable to find SSM parameter in second region
- fix(securityhub): failure disabling SecurityHub standards
- fix:(guardduty): issue configuring GuardDuty for opt-in regions
- fix(uninstaller): delete termination protected config repo
- fix(uninstaller): ecr delete error handling
- fix(uninstaller): ecr cleanups with full uninstall option
- fix(logging): ignore CloudWatch logs retention when existing log retention is higher than specified in global config
- fix(logging): fix organization trail centralized logging region parameter
- fix(config): VPC route validation fails when no route specified
- fix(cloudtrail): check for cloudtrail.enable property before creating account trails

### Configuration Changes

- chore: consolidate finance configs to lza-sample-config
- chore: remove default limits increase from lza-sample-config config
- chore: update education config
- chore: add lifecycle rules to lza-sample-config
- fix: update the readme file name in AWS GovCloud (US) configurations
- fix: update lock down scp with control tower role
- enhancement: enabled versioning on sample template s3 buckets

## [1.3.0] - 2022-12-21

### Added

- feat(installer): add support for organization only install
- feat(network): add ability to create site-to-site vpn to tgw
- feat(network): add ability to specify file with list of suricata rules for network firewall
- feat(network): add ability to specify transit gateway peering
- feat(network): add ability to create routes for vpc peering connections
- feat(network): add ability to create and reference VGWs for VPNs, subnet routes, and gateway route table associations
- feat(network): add ability to create third-party firewalls
- feat(network): add ability to configure firewall manager
- feat(network): add ability to define ALBs and NLBs
- feat(logs): allow specification of centralized logging bucket region independent of home region
- feat(iam): add ability for IAM policy replacements
- feat(organizations): add support to ignore organizational units
- feat(organizations): add functionality to move accounts between ous (orgs-only install)
- feat(security): add centralized and configurable sns topics
- feat(security): add ability to create ACM from s3 and integrate that with ELBv2
- feat(guardduty): enable S3 export config override
- feat(guardduty): provide functionality to enable EKS protection
- feat(ssm): enable SSM Inventory
- feat(securityhub): add support for CIS 1.4.0 controls in SecurityHub
- feat(cloudformation): Create custom CloudFormation stacks
- feat(s3): add ability to define policy statements to s3 buckets and keys
- feat(quotas): limits increase for services
- feat(sso): add ability to configure iam identity center
- feat(mad): add ability to configure managed ad
- feat(kms): allow parameter replacement in key files

### Changed

- enhancement(network): add use of static CIDR property for VPC templates
- enhancement(network): update Direct Connect custom resource logic to handle asynchronous actions
- enhancement(network): add Resolver endpoint name to deployed endpoints
- enhancement(logging): transform cloudwatch logs data to allow query from athena
- enhancement(organizations): move replacements to stack level
- enhancement(organizations): added checks for scps with no OUs or accounts
- enhancement(organizations): validate scp count
- enhancement(configs): add config rules and ssm auto remediation in AWS GovCloud (US) reference config
- fix(logging): update central log key lookup set log bucket to central log region
- fix(logging): move account CloudTrail S3 logs to central log bucket
- fix(organizations): add cases for null organizations and accounts in SCP
- fix(pipeline): force bootstraping to run in global region and home region if missing
- fix(ssm) limit api calls to 20 accounts per invocation
- fix(sns): update sns policies
- fix(sns): added account check on sns kms key policy
- fix(kms): add ebs kms policy for cloud9
- fix(security): updated sns topic to use home region rather than global region

### New Configurations

- [US Aerospace](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/aerospace.html)
- [US State and Local Government Central IT](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/central-it.html)
- [Canadian Centre for Cyber Security (CCCS) Cloud Medium](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/canadian-centre-for-cyber-security-cccs-cloud-medium.html)
- [Trusted Secure Enclaves Sensitive Edition (TSE-SE) for National Security, Defence, and National Law Enforcement](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/trusted-secure-enclaves-sensitive-edition-for-national-security-defence-and-national-law-enforcement.html)
- [Elections](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/elections.html)
- [Finance (Tax)](https://docs.aws.amazon.com/solutions/latest/landing-zone-accelerator-on-aws/finance-tax.html)

## [1.2.2] - 2022-11-04

### Changed

- fix(budgets) budgets causing operations stack to fail
- fix(app) wrap execution in try/catch to surface errors

## [1.2.1] - 2022-10-13

### Added

- feat(govcloud): add updated govcloud config files
- feat(govcloud): add govcloud account vending service catalog product
- feat(configs): add healthcare sample config files
- feat(configs): add support aws-cn and config files

### Changed

- fix(cloudwatch): change security config to support CT organization-level cloudtrail log metrics creation
- fix(logging): cloudwatch log replication in aws-us-gov partition
- fix(config): syntax error AWS GovCloud (US) config
- fix(bootstrap): cdk centralization bug fix
- fix(logging): move session manager principal access
- fix(security): update package dependencies
- fix(installer): solution-helper is emitting delete event
- fix(installer): remove installer kms key from loggroup
- fix(logging): log replication KMS created in log receiving account only
- fix(config): update network config to align with diagrams
- fix(logging): set resource dependence for accountTrail CloudWatch log group.
- fix (pipeline): fix issue with changeset creation and bootstrap

## [1.2.0] - 2022-09-22

### Added

- feat(iam): add path property to IAM RoleSets
- feat(logging): Allow configuration of CloudTrail Insights and configuration of Organization Trail
- feat(logging): Centralized Logging
- feat(network): add ability to configure Gateway Load Balancer
- feat(network): AWS Outpost Support
- feat(network): Add ability to configure Direct Connect
- feat(network): add ability to define gateway route tables
- feat(organizations): Update guardrail scp to include CloudTrail and CloudWatch Logs
- feat(partition): add support for aws-iso-b
- feat(s3): Apply Lifecycle Rules to Central Log Bucket
- feat(security): localize KMS key for every environment and service
- feat(security): Add Custom KMS CMKs
- enhancement(network): Add tags to RAM shared subnets/vpc

### Changed

- fix(budgets): Budget reports deployment targets bug
- fix(config): add checks for OU presence in organization config file from other config files where OUs are referred
- fix(config): Fix issues in network-config.yaml reference
- fix(iam): iam user password is not set properly
- fix(iam): Cross Account SSM parameter role creates in every region
- fix(installer): Updating git Personal Access Token not working once it's expired
- fix(installer): Fix duplicate execution of pipeline
- fix(logging):Update sessionmanager logging
- fix(logging): Existing organization trail fails in organization stack
- fix(logging) - lambdaKey lookup only in homeRegion
- fix(network): VPC templates rework
- fix(network): Fix bug with tcpFlags and source/destination bug with network firewall
- fix(network): move endpoint creation to new GWLB-specific stack
- fix(network): allow multiple VPCs to fetch a RAM share ID for the same IPAM pool or network firewall policy
- fix(network): VPC flowlog bucket exists failure when network-vpc stack updates with new vpc with s3 flow log destination
- fix(s3): added error logic for expiration values
- fix(security) AWS Macie ExportConfigClassification fails when new account added
- fix(security): Check keyManagementService for undefined
- fix(security): permissions for CrossAccountAcceleratorSsmParamAccessRole
- fix(security): When excluded in config, do not enable the automatically enabled standards for security hub
- fix(security): Fix issue with GuardDuty S3 protection not enabled in all accounts
- fix(security): Empty EBS encryption key in default config file causes pipeline failure
- fix(installer): Enable pipeline notification only for the regions that support AWS CodeStar
- chore(build): upgrade to cdk v2.28.0

## [1.1.0] - 2022-08-22

### Added

- feat(auditmanager): add support to enable AWS Audit Manager
- feat(cloudformation): enable termination protection for all stacks
- feat(config): Add the ability to add tags to AWS Config rules
- feat(controltower): add drift detection for AWS Control Tower
- feat(detective): add support to enable Amazon Detective
- feat(installer): add ability to launch the accelerator pipeline at completion of installer pipeline
- feat(network): add managed prefix list as a destination in subnet and tgw route tables
- feat(network): add ability to define Amazon Route 53 resolver SYSTEM rules
- feat(vpc): add ability to use IPAM address pools
- enhancement: add AWS GovCloud (US) sample configuration

### Changed

- fix(organizations): security services Amazon GuardDuty, Amazon Macie, and AWS Security Hub failing when multiple new regions registered
- fix(organizations): fix organizational unit creation and GovCloud account add to organization
- fix(iam): fix failing pipeline tests due to service linked role descriptions
- fix(network): vpc interface endpoints workflows for GovCloud
- fix(network): outbound NACL entries causing duplicate entry error
- fix(network): Add check for route entry types in network-vpc stack
- fix(route53): add uuid to r53association custom resource to force reevaluation
- enhancement(network): make route table target property optional
- enhancement(budget): budgets scope based on account or ou
- enhancement(backup): update backup vaults to use the accelerator key
- enhancement(pipeline): move config lint checks to build stage
- enhancement(organizations): add pitr to config table
- chore(build): update to javascript sdk v2.1152.0
- chore(build): upgrade to cdk v2.25.0
- chore(build): update lerna to 5.1.8
- chore(readme): update installer stack instructions
- chore(iam): Update default boundary policy to require MFA
- chore(installer): Added email constraints for installer stack

## [1.0.1] - 2022-06-03

### Changed

- fix(installer): require branch param in installer
- fix(accounts): accounts stack fails in GovCloud when enabling SERVICE_CONTROL_POLICY type
- enhancement: added more explicit error message in account config
- fix(controltower): support creation of new account in nested OU with Control Tower

## [1.0.0] - 2022-05-23

### Added

- All files, initial version
